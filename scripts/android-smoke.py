"""Run against the disposable Setlist_API35 AVD. Resets Setlist Dev only."""
import argparse
import gzip
import http.client
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
import time
import unittest
import xml.etree.ElementTree as ET
from datetime import date, timedelta
from pathlib import Path

import uiautomator2 as u2

SERIAL = "emulator-5576"
APP = "com.nasooholabi.setlist"
ROOT = Path(__file__).resolve().parents[1]
APK = ROOT / "android/app/build/outputs/apk/release/setlist-e2e.apk"
bench = None


def adb(*args, timeout=30):
    result = subprocess.run(
        ["adb", "-s", SERIAL, *args], timeout=timeout, capture_output=True, encoding="utf-8"
    )
    if result.returncode:
        raise RuntimeError(f"adb {args[0]} failed: {result.stderr or result.stdout}")
    return result.stdout.strip()


def shell(*args):
    return adb("shell", shlex.join(map(str, args)))


def screen():
    start = time.monotonic()
    xml = device.dump_hierarchy()
    nodes = list(ET.fromstring(xml).iter("node"))
    if bench:
        bench.add("automation.hierarchy_ms", (time.monotonic() - start) * 1000)
        bench.add("automation.hierarchy_bytes", len(xml.encode()))
        bench.add("automation.node_count", len(nodes))
    return nodes


def find(label):
    start = time.monotonic()
    deadline = start + 14
    while time.monotonic() < deadline:
        nodes = screen()
        labels = []
        for node in nodes:
            if node.get("package") != APP:
                continue
            for key in ("content-desc", "text"):
                value = node.get(key)
                if value:
                    labels.append(value)
                    if value == label and (label not in ("Weight (kg)", "What made this set take longer? (optional)") or key == "content-desc"):
                        if bench:
                            bench.add("automation.find_ms", (time.monotonic() - start) * 1000)
                        return node
        time.sleep(0.15)
    raise AssertionError(f"Missing {label!r}. Visible: {labels}")


def tap(label):
    node = find(label)
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    start = time.monotonic()
    shell("input", "tap", (x1 + x2) // 2, (y1 + y2) // 2)
    if bench:
        bench.add("automation.adb_tap_ms", (time.monotonic() - start) * 1000)
    time.sleep(0.35)


def launch():
    output = shell("am", "start", "-W", "-n", APP + "/.MainActivity")
    if bench:
        for key, value in re.findall(r"(TotalTime|WaitTime): (\d+)", output):
            bench.add("launch." + key + "_ms", int(value))


def stop():
    if bench:
        bench.snapshot()
    shell("am", "force-stop", APP)


def sql(query):
    # Polling for a Coach reply can overlap the app's SQLite commit.
    start = time.monotonic()
    output = shell("sqlite3", "-cmd", ".timeout 5000", f"/data/data/{APP}/files/SQLite/setlist.db", query)
    if bench:
        bench.add("automation.adb_sql_ms", (time.monotonic() - start) * 1000)
    return output


def chat():
    return json.loads(sql("SELECT value FROM settings WHERE key='chat'"))


def prepare():
    if adb("emu", "avd", "name").splitlines()[0] != "Setlist_API35":
        raise RuntimeError("Only the dedicated Setlist_API35 test AVD is allowed")
    adb("root")
    adb("wait-for-device")
    if shell("id", "-u") != "0":
        raise RuntimeError("Use the default AOSP image for fixture access")
    shell("input", "keyevent", "KEYCODE_WAKEUP")
    shell("wm", "dismiss-keyguard")
    shell("wm", "density", 340)
    global device
    device = u2.connect(SERIAL)
    device.jsonrpc.setConfigurator({"waitForIdleTimeout": 100})
    print(adb("install", "-r", str(APK), timeout=120))


def seed_workout(label, key="rope", kg=40, reps=10, guide=None):
    stop()
    step = {
        "id": key, "label": label, "kind": "sets", "kg": kg,
        "repsPerSet": reps, "target": 2, "restSeconds": 300, "details": "",
    }
    if guide:
        step["guideId"] = guide
    fixture = [{
        "role": "assistant", "content": "Ready",
        "plan": {"title": "Strength", "date": None, "steps": [step]},
        "session": {"current": key, "sets": {}, "done": [], "date": "2026-12-22"},
    }]
    sql("INSERT OR REPLACE INTO settings VALUES ('chat','" + json.dumps(fixture) + "')")
    launch()
    find(label)


def send_message(message):
    # Keep the keyboard from moving the Send button or obscuring a dialog.
    before = find("Send").get("bounds")
    tap("Ask Coach")
    device(description="Ask Coach").set_text(message)
    if "mInputShown=true" in shell("dumpsys", "input_method"):
        device.press("back")
    deadline = time.monotonic() + 5
    while find("Send").get("bounds") != before:
        if time.monotonic() > deadline:
            raise AssertionError("Keyboard still covers the Coach controls")
        time.sleep(0.1)
    tap("Send")


class AndroidTest(unittest.TestCase):
    def setUp(self):
        self.assertEqual(shell("pm", "clear", APP), "Success")
        shell("pm", "grant", APP, "android.permission.POST_NOTIFICATIONS")
        shell("appops", "set", APP, "SCHEDULE_EXACT_ALARM", "allow")
        start = time.monotonic()
        launch()
        find("Build a workout")
        if bench:
            bench.add("launch.train_ready_ms", (time.monotonic() - start) * 1000)


class WorkoutTests(AndroidTest):
    def test_build_stop_review_and_save(self):
        tap("Build a workout")
        tap("Add exercise")
        device(description="Exercise name").set_text("Rows")
        if not device(text="Save exercise").exists:
            device.swipe_ext("up", scale=0.4)
        tap("Save exercise")
        tap("Start workout")
        find("Rows")
        tap("Complete set")
        find("Skip rest")
        tap("Coach")
        send_message("Stop my workout")
        tap("Keep workout")
        self.assertTrue(device(text="Keep workout").wait_gone(timeout=5))
        self.assertIn("rest", chat()[0]["session"])
        send_message("Stop my workout")
        tap("Stop and review")
        find("Review workout")
        self.assertNotIn("rest", chat()[0]["session"])
        self.assertEqual(sql("SELECT count(*) FROM journal"), "0")
        stop()
        launch()
        tap("Save to log")
        find("Rows")
        self.assertEqual(json.loads(sql("SELECT data FROM journal"))["sets"], [10])
        self.assertNotIn("session", chat()[0])
        stop()
        launch()
        find("Build a workout")
        tap("Log")
        find("Rows")
        find("1 set / 10 reps")

    def test_rest_restart_and_edit_weights(self):
        seed_workout("Chest press", "press", 25, 6)
        assert find("Weight (kg)").get("text") != "25"
        tap("Start set")
        start = chat()[0]["session"]["pace"]["press"]["started"]
        tap("Weight (kg)")
        shell("input", "text", "42.5")
        tap("Complete set")
        find("Skip rest")
        assert chat()[0]["session"]["sets"]["press"] == [{"reps": 6, "kg": 42.5}]
        tap("Weight (kg)")
        shell("input", "text", "30")
        time.sleep(0.5)
        stop()
        assert chat()[0]["session"]["loads"]["press"] == 30
        launch()
        tap("Skip rest")
        first = chat()[0]["session"]["pace"]["press"]["history"][0]
        assert first["skipped"] and first["started"] == start
        assert start < first["finished"] < first["restEnded"] < first["restUntil"]
        tap("Start set")
        stop()
        # Simulate spending over two minutes away, without changing Android's clock.
        messages = chat()
        messages[0]["session"]["pace"]["press"]["started"] -= 125000
        sql("UPDATE settings SET value='" + json.dumps(messages) + "' WHERE key='chat'")
        launch()
        tap("What made this set take longer? (optional)")
        shell("input", "text", "Equipment")
        shell("input", "keyevent", "KEYCODE_BACK")
        tap("Complete set")
        tap("Save to log")
        find("Edit")
        data = json.loads(sql("SELECT data FROM journal"))
        assert data["efforts"][1]["reason"] == "Equipment", data
        find("Equipment")
        assert data["sets"] == [6, 6] and data["kg"] is None, data
        assert data["notes"] == "6 reps @ 42.5 kg, 6 reps @ 30 kg", data
        tap("Edit")
        device(description="Set 2 weight (kg)").set_text("27.5")
        if not device(text="Save workout").exists:
            device.swipe_ext("up", scale=0.5)
        tap("Save workout")
        find("Edit")
        edited = json.loads(sql("SELECT data FROM journal"))
        assert edited["efforts"][0] == data["efforts"][0]
        assert edited["efforts"][1] == dict(data["efforts"][1], kg=27.5)
        assert "30 kg" not in edited["notes"]

    def test_signed_out_queue(self):
        tap("Coach")
        tap("Coach model, Sol")
        find("GPT-6.2 Sol")
        find("GPT-6.1 Terra")
        tap("GPT-6 Luna")
        find("Coach model, Luna")
        for message in ["First", "Second"]:
            tap("Ask Coach")
            shell("input", "text", message)
            tap("Send")
        stop()
        launch()
        tap("Coach")
        find("Coach model, Luna")
        find("Second")
        assert [m["content"] for m in chat() if "pending" in m] == ["First", "Second"]
        assert [m["pending"]["model"] for m in chat() if "pending" in m] == ["gpt-6-luna"] * 2

    def test_quick_set_undo(self):
        tap("Open assisted pull-ups")
        tap("Start set")
        tap("Complete set")
        tap("End rest")
        active = json.loads(sql("SELECT value FROM settings WHERE key='active'"))
        assert active["weights"] == [None], active
        assert active["pace"]["history"][0]["skipped"]
        tap("Setup")
        device(description="Weight (kg), blank if unknown").set_text("17.5")
        tap("Done")
        tap("Complete set")
        stop()
        launch()
        tap("Undo set")
        active = json.loads(sql("SELECT value FROM settings WHERE key='active'"))
        assert active["weights"] == [None] and active["kg"] == "17.5"
        assert len(active["pace"]["history"]) == 1

    def test_guide_and_drop_set(self):
        seed_workout("Lat pulldown", guide="lat")
        tap("How to: Lat pulldown")
        find("Lat machine / Wide bar")
        time.sleep(2)
        tap("Pause")
        tap("Reset view")
        tap("Close")
        tap("Use suggested 40 kg")
        tap("Start set")
        tap("Change mid-set")
        device(description="Reps already done").set_text("6")
        tap("Decrease by 5 kg")
        tap("Decrease by 5 kg")
        tap("Continue set")
        stop()
        launch()
        find("Reps")
        device(description="Reps").set_text("4")
        tap("Complete set")
        find("Skip rest")
        tap("Decrease by 2.5 kg")
        session = chat()[0]["session"]
        effort = session["pace"]["rope"]["history"][0]
        assert effort["started"] < effort["finished"]
        assert session["loads"]["rope"] == 27.5
        assert session["sets"]["rope"][0]["reps"] == 10
        assert effort["parts"] == [{"kg": 40, "reps": 6}, {"kg": 30, "reps": 4}]

    def check_machine(self, label, model):
        seed_workout(label, guide="curl")
        assert device(textContains=model).exists(timeout=10)
        tap("Start set")
        tap("Pause")
        tap("Hide figure")
        tap("Show figure")
        tap("Reset view")
        tap("Play")
        tap("Use suggested 40 kg")
        tap("Decrease by 2.5 kg")
        tap("Complete set")
        find("Skip rest")
        session = chat()[0]["session"]
        assert session["sets"]["rope"] == [{"kg": 37.5, "reps": 10}]
        assert session["pace"]["rope"]["history"][0]["started"]

    def test_leg_curl(self):
        self.check_machine("Cable leg curl", "M990")

    def test_leg_extension(self):
        self.check_machine("Leg extension", "M991")

    def test_leg_press(self):
        self.check_machine("Leg press", "HORIZONTAL PRESS")


PROMPT = "Can you give me a workout plan for tomorrow"
FILES = f"/data/data/{APP}/files/e2e-"


def start_request():
    stop()
    shell("touch", FILES + "enabled")
    launch()
    tap("Coach")
    find("Coach model, Sol")
    send_message(PROMPT)
    wait_for_request()


def wait_for_request():
    deadline = time.monotonic() + 15
    while shell("sh", "-c", f"test -s {FILES}request && echo ready || echo waiting") != "ready":
        if time.monotonic() > deadline:
            raise AssertionError("No Coach request. Rebuild the emulator test APK.")
        time.sleep(.25)


def coach_case(labels=None, responder=None):
    start = time.monotonic()
    start_request()
    with tempfile.TemporaryDirectory() as tmp:
        request = Path(tmp) / "request.gz"
        reply = Path(tmp) / "reply.json"
        adb("pull", FILES + "request", str(request))
        decoded = gzip.decompress(request.read_bytes())
        body = json.loads(decoded)
        if bench:
            bench.add("coach.request_bytes", request.stat().st_size)
            bench.add("coach.uncompressed_bytes", len(decoded))
            bench.add("coach.compression_pct", 100 * (1 - request.stat().st_size / len(decoded)))
        assert body["input"][-1] == {"role": "user", "content": PROMPT}
        assert body["model"] == "gpt-6.2-sol"
        assert "Power House" in json.loads(body["input"][0]["content"])["trainingGuidance"]
        tomorrow = str(date.fromisoformat(body["date"]) + timedelta(days=1))
        if responder:
            generated = responder(request, reply)
        else:
            plan = {"title": "Strength", "date": tomorrow, "steps": [
                {"kind": "sets", "label": label, "target": 3, "repsPerSet": 10, "kg": 20}
                for label in labels
            ]}
            reply.write_text(json.dumps({"output": [{
                "type": "function_call", "name": "plan",
                "arguments": json.dumps({"mode": "create", "reply": "Ready", "plan": plan})
            }]}))
        if bench:
            bench.add("coach.reply_bytes", reply.stat().st_size)
        adb("push", str(reply), FILES + "tmp")
        shell("mv", FILES + "tmp", FILES + "reply")
    deadline = time.monotonic() + 15
    while chat()[-1]["role"] != "assistant":
        if time.monotonic() > deadline:
            raise AssertionError("Coach reply never reached chat")
        time.sleep(.25)
    result = chat()[-1]
    if bench:
        bench.add("coach.scenario_to_reply_ms", (time.monotonic() - start) * 1000)
    if labels == ["Rope pushdown"]:
        assert result.get("cardUnavailable") and "plan" not in result
        find("Coach couldn’t load the card. No changes were applied.")
        assert not device(description="Start workout").exists
        return
    assert "plan" in result and not result.get("cardUnavailable"), result
    assert result["plan"]["date"] == tomorrow
    names = [s["label"] for s in result["plan"]["steps"]]
    if responder and generated:
        assert names == [step["label"] for step in generated["steps"]], result
        assert 2 <= len(names) <= 4 and len(names) == len(set(names)), names
    if labels:
        assert names == [name for name in labels if name != "Chest press"], names
        assert ("Chest press" in result["content"]) == ("Chest press" in labels)
    for _ in range(6):
        if device(description="Start workout").exists(timeout=1):
            break
        device.swipe_ext("up", scale=.5)
    tap("Start workout")
    assert chat()[-1]["session"]["current"]
    stop()
    launch()
    find(names[0])
    assert chat()[-1]["session"]["current"]


class CoachTests(AndroidTest):
    def test_interrupted_request_retry_and_cancel(self):
        start_request()
        find("Coach is replying")
        original = chat()[-1]["pending"]
        self.assertEqual(original["state"], "sending")
        stop()
        shell("rm", FILES + "request")
        launch()
        tap("Coach")
        find("Retry message")
        self.assertEqual(chat()[-1]["pending"]["state"], "failed")
        # A recovered send must wait for the user to request another attempt.
        shell("test", "!", "-e", FILES + "request")
        tap("Retry message")
        wait_for_request()
        self.assertEqual(chat()[-1]["pending"]["id"], original["id"])
        tap("Cancel message")
        self.assertEqual(chat(), [])
        stop()
        launch()
        tap("Coach")
        find("Ask Coach")
        self.assertEqual(chat(), [])

    def test_unavailable_equipment(self):
        coach_case(["Rope pushdown"])

    def test_partial_plan(self):
        coach_case(["Lat pulldown", "Chest press"])

    def test_machine_model_numbers(self):
        coach_case(["M990 Seated Leg Curl", "Leg extension (M991)"])


def live_coach(request, reply):
    # Keep the real credential on the host. Never forward it across redirects.
    connection = http.client.HTTPSConnection("kestrel-667f9182.up.railway.app", timeout=80)
    try:
        connection.request("POST", "/v1/setlist/coach", request.read_bytes(), {
            "Authorization": "Bearer " + os.environ["SETLIST_E2E_TOKEN"],
            "Content-Type": "application/json",
            "Content-Encoding": "gzip",
        })
        response = connection.getresponse()
        if response.status != 200:
            raise RuntimeError(f"Kestrel returned HTTP {response.status}")
        reply.write_bytes(response.read())
    finally:
        connection.close()


class AgentTests(AndroidTest):
    def drive(self, goal, allowed, finish, limit=7):
        history = bench.actions
        for _ in range(limit):
            visible = {node.get(attr) for node in screen() if node.get("package") == APP
                       for attr in ("content-desc", "text")}
            options = sorted(visible.intersection(allowed))
            self.assertTrue(options, f"No allowed controls after {history}")
            action = agent.choose(goal, history, options)
            # Resolve the selected label again after inference. Never execute model code.
            tap(action)
            history.append(action)
            if action == finish:
                return
        self.fail(f"Agent exceeded {limit} actions: {history}")

    def test_timed_quick_set(self):
        self.drive(
            "Open assisted pull-ups. Start timing the set, complete it, then end rest.",
            {"Open assisted pull-ups", "Setup", "Start set", "Complete set",
             "End rest", "Undo set", "Back to Train", "Close", "Done"},
            "End rest",
        )
        active = json.loads(sql("SELECT value FROM settings WHERE key='active'"))
        self.assertEqual(len(active["sets"]), 1)
        effort = active["pace"]["history"][0]
        self.assertLess(effort["started"], effort["finished"])
        self.assertTrue(effort["skipped"])

    def test_choose_model(self):
        self.drive(
            "Open Coach and change its model from Sol to GPT-6 Luna.",
            {"Train", "Log", "Coach", "Coach model, Sol", "Coach model, Terra",
             "GPT-6.2 Sol", "GPT-6.1 Terra", "GPT-6 Luna", "Cancel"},
            "GPT-6 Luna",
        )
        find("Coach model, Luna")
        stop()
        launch()
        tap("Coach")
        find("Coach model, Luna")

    def test_generated_workout(self):
        coach_case(responder=agent.plan)


class LiveTests(AndroidTest):
    def test_live_plan(self):
        coach_case(responder=live_coach)


class AndroidResult(unittest.TextTestResult):
    def startTest(self, test):
        super().startTest(test)
        if bench:
            bench.start(test.id().removeprefix("__main__."))

    def stopTest(self, test):
        if bench:
            bench.finish(not any(t == test for t, _ in self.errors + self.failures))
        super().stopTest(test)

    def capture(self, test):
        out = ROOT / ".private" / "android-failure" / test.id()
        try:
            out.mkdir(parents=True, exist_ok=True)
            device.screenshot(str(out / "screen.png"))
            (out / "screen.xml").write_text(device.dump_hierarchy(), encoding="utf-8")
            print("Failure artifacts:", out)
        except Exception as error:
            print("Could not save failure artifacts:", error)

    def addError(self, test, err):
        super().addError(test, err)
        self.capture(test)

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.capture(test)


if __name__ == "__main__":
    groups = {
        "workout": [WorkoutTests],
        "coach": [CoachTests],
        "all": [WorkoutTests, CoachTests],
        "agent": [AgentTests],
        "live": [LiveTests],
    }
    parser = argparse.ArgumentParser()
    parser.add_argument("--suite", choices=groups, default="all")
    parser.add_argument("--case", help="Run tests whose names contain this string")
    parser.add_argument("--benchmark", action="store_true")
    parser.add_argument("--repeat", type=int, default=1)
    args = parser.parse_args()
    if args.suite == "live" and not os.getenv("SETLIST_E2E_TOKEN"):
        parser.error("Live testing requires SETLIST_E2E_TOKEN")
    if args.repeat < 1 or (args.suite == "live" and args.repeat != 1):
        parser.error("Use a positive repeat count. Live calls cannot be repeated.")
    if not __debug__:
        parser.error("Run without Python optimization so assertions are enabled")
    loader = unittest.TestLoader()
    if args.case:
        loader.testNamePatterns = [f"*{args.case}*"]
    tests = unittest.TestSuite(loader.loadTestsFromTestCase(cls)
                               for _ in range(args.repeat) for cls in groups[args.suite])
    if not tests.countTestCases():
        parser.error("No matching tests")
    prepare()
    if args.benchmark or args.suite == "agent" or args.repeat > 1:
        from android_bench import Benchmark
        bench = Benchmark(ROOT, APK, shell, APP, args.suite)
    if args.suite == "agent":
        from android_agent import LocalAgent
        agent = LocalAgent(bench)
        bench.meta["model"] = agent.model
    result = unittest.TextTestRunner(stream=sys.stdout, resultclass=AndroidResult, verbosity=2).run(tests)
    if bench:
        for warning in sorted(bench.warnings):
            print("Benchmark warning:", warning)
    raise SystemExit(0 if result.wasSuccessful() else 1)
