"""Bounded local inference. No provider SDK, proxies, redirects or credential forwarding."""
import gzip
import http.client
import json
import os
import time


def fields(**properties):
    return {"type": "object", "properties": properties,
            "required": list(properties), "additionalProperties": False}


class LocalAgent:
    def __init__(self, benchmark):
        self.bench = benchmark
        self.port = int(os.getenv("SETLIST_LM_PORT", "8081"))
        models = self.request("/api/v1/models")["models"]
        loaded = [instance["id"] for model in models if model["type"] == "llm"
                  for instance in model["loaded_instances"]]
        self.model = os.getenv("SETLIST_LM_MODEL") or (loaded[0] if loaded else None)
        if self.model not in loaded:
            raise RuntimeError(f"Load a local LM Studio model first. Loaded models: {loaded}")
        print(f"LM Studio on 127.0.0.1:{self.port}, model {self.model}")

    def request(self, path, body=None):
        client = http.client.HTTPConnection("127.0.0.1", self.port, timeout=70)
        try:
            client.request("POST" if body else "GET", path, body, {"Content-Type": "application/json"})
            response = client.getresponse()
            raw = response.read()
            if response.status != 200:
                raise RuntimeError(f"Local LM Studio returned HTTP {response.status}: {raw[:300]!r}")
            if body:
                self.bench.add("lm.response_bytes", len(raw))
            return json.loads(raw)
        finally:
            client.close()

    def generate(self, instruction, messages, schema, limit):
        payload = json.dumps({
            # Keep constrained JSON in the final answer even on reasoning models.
            "model": self.model, "temperature": 0, "max_tokens": limit, "reasoning_effort": "none",
            "messages": [{"role": "system", "content": instruction}, *messages],
            "response_format": {"type": "json_schema", "json_schema": {
                "name": "setlist", "strict": True, "schema": schema,
            }},
        }).encode()
        self.bench.add("lm.request_bytes", len(payload))
        start = time.monotonic()
        result = self.request("/api/v0/chat/completions", payload)
        elapsed = time.monotonic() - start
        self.bench.add("lm.latency_ms", elapsed * 1000)
        for key in ("prompt_tokens", "completion_tokens", "total_tokens"):
            self.bench.add("lm." + key, result["usage"][key])
        for key in ("tokens_per_second", "time_to_first_token", "generation_time"):
            value = result.get("stats", {}).get(key)
            if isinstance(value, (int, float)):
                self.bench.add("lm." + key, value)
        choice = result["choices"][0]
        if choice["finish_reason"] != "stop":
            raise AssertionError(f"Local generation ended with {choice['finish_reason']}")
        content = choice["message"].get("content")
        if not content or not content.strip():
            raise AssertionError("LM Studio returned no final JSON answer")
        return json.loads(content)

    def choose(self, goal, history, controls):
        observation = json.dumps({"goal": goal, "already_tapped": history, "visible": controls})
        result = self.generate(
            "You are testing Setlist. Choose the next single visible control to reach the goal. "
            "Follow the goal in order. Repeat an action only when the goal requires it, "
            "such as completing another set after a rest.",
            [{"role": "user", "content": observation}],
            fields(action={"type": "string", "enum": controls}), 64,
        )
        action = result["action"]
        if action not in controls:
            raise AssertionError("LM Studio returned a control outside the visible allowlist")
        return action

    def plan(self, request, reply):
        body = json.loads(gzip.decompress(request.read_bytes()))
        # Constrain the wire format only. Setlist still validates the generated card.
        step = fields(kind={"type": "string", "enum": ["sets"]},
                      label={"type": "string"}, target={"type": "integer"},
                      repsPerSet={"type": "integer"}, restSeconds={"type": "integer"})
        schema = fields(reply={"type": "string"}, plan=fields(
            title={"type": "string"}, date={"type": "string"},
            steps={"type": "array", "items": step, "minItems": 2, "maxItems": 4}))
        args = self.generate(
            f"Today is {body['date']}. Create a short strength workout for the requested date "
            "in YYYY-MM-DD. Follow trainingGuidance and use exact confirmed labels. "
            "Target is number of sets. Use two to four distinct strength exercises.",
            body["input"], schema, 512,
        )
        args["mode"] = "create"
        reply.write_text(json.dumps({"output": [{
            "type": "function_call", "name": "plan", "arguments": json.dumps(args),
        }]}), encoding="utf-8")
        return args["plan"]
