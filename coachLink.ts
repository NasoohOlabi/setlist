import { gzipSync, strFromU8, strToU8, zlibSync } from "fflate";
import type { Diagnostic } from "./diagnostics.ts";
import { coachUrl, rejectSession } from "./kestrel.ts";

export type CoachProgress = {
  phase: "photo" | "thinking" | "plan" | "review";
  text?: string;
};

// This belongs to one open chat. Never persist the dictionary, credentials or
// partial replies. Opening a new chat or signing out discards the entire link.
export type CoachLink = {
  digest: (text: string) => Promise<string>;
  progress: (value: CoachProgress) => void;
  supported?: string;
  remember?: (value?: string) => void;
  disconnect?: () => void;
  base?: { key: string; bytes: Uint8Array; expires: number };
};

export class CoachStreamError extends Error {
  status: number;
  constructor(status = 0) {
    super(status === 422 ? "Coach couldn’t finish the reply. Try a shorter request."
      : status ? "Kestrel error " + status + ". Try again later." : "Coach connection interrupted.");
    this.status = status;
  }
}

// Split on LF before decoding. A radio packet can split even a single Arabic
// character. Only a terminal output object is eligible for card validation.
async function readStream(response: Response, link: CoachLink, metric: Diagnostic, start: number) {
  const reader = response.body?.getReader();
  if (!reader) throw new CoachStreamError();
  // Only a linked response promises a four-second heartbeat. Release silent
  // sockets even when Android still thinks the cellular link is connected.
  const expire = () => { void reader.cancel().catch(() => {}); };
  link.disconnect = expire;
  let stall: ReturnType<typeof setTimeout> | undefined;
  let tail = new Uint8Array(0);
  let preview = "";
  metric.decodedReplyBytes = 0;
  try {
    while (true) {
      stall = setTimeout(expire, 15_000);
      const { done, value } = await reader.read().catch(() => { throw new CoachStreamError(); });
      clearTimeout(stall);
      if (done) throw new CoachStreamError();
      metric.decodedReplyBytes += value.length;
      if (metric.decodedReplyBytes > 1024 * 1024) throw Error("Oversized Coach reply.");
      const bytes = new Uint8Array(tail.length + value.length);
      bytes.set(tail);
      bytes.set(value, tail.length);
      let offset = 0;
      for (let i = tail.length; i < bytes.length; i++) {
        if (bytes[i] !== 10) continue;
        const line = strFromU8(bytes.subarray(offset, i)).trim();
        offset = i + 1;
        if (!line) continue; // receipt or heartbeat
        const part = JSON.parse(line);
        if (Array.isArray(part?.output)) return part;
        if (Number.isInteger(part?.error) && part.error >= 400 && part.error <= 599)
          throw new CoachStreamError(part.error);
        if (part?.card === "plan") link.progress({ phase: "plan" });
        else if (typeof part === "string" && preview.length < 500) {
          preview = (preview + part).slice(0, 500);
          // A control reply is consumed locally, never shown as chat text.
          if (!preview.trimStart().startsWith("[")) link.progress({ phase: "thinking", text: preview });
        } else continue;
        metric.previewMs ??= Date.now() - start;
      }
      tail = bytes.slice(offset);
    }
  } finally {
    clearTimeout(stall);
    if (link.disconnect === expire) link.disconnect = undefined;
    reader.releaseLock();
  }
}

export async function postCoach(
  token: string,
  json: string,
  request: typeof fetch,
  record: (event: Diagnostic) => void,
  messageId?: string,
  link?: CoachLink,
  vocabulary?: string,
) {
  const source = strToU8(json);
  // A retry gets the same key, but changed progress, a review or a different
  // model must never reuse an old result, even for the same queued message.
  const key = link && messageId ? await link.digest(messageId + "\n" + json) : undefined;
  let base: { key: string; body: Uint8Array } | undefined;
  if (key && link) {
    if (link.base && link.base.expires > Date.now())
      base = { key: link.base.key, body: zlibSync(source, { level: 6, dictionary: link.base.bytes }) };
    // A brief clarification doesn't include the gym catalog. When returning
    // to planning, the public vocabulary can then beat the previous turn.
    // Avoid a second compression pass on already tiny follow-ups.
    if ((!base || base.body.length > 512) && link.supported && vocabulary &&
        link.supported === "v" + (await link.digest(vocabulary)).slice(0, 12)) {
      const body = zlibSync(source, { level: 6, dictionary: strToU8(vocabulary) });
      if (!base || body.length < base.body.length) base = { key: link.supported, body };
    }
  }
  for (let dictionary = base; ; dictionary = undefined) {
    const body = dictionary?.body ?? gzipSync(source, { level: 6, mtime: 0 });
    const encoding = dictionary ? "deflate" : "gzip";
    const start = Date.now();
    const metric: Diagnostic = {
      stage: "response", encoding,
      uploadBytes: body.byteLength, decodedUploadBytes: source.length,
    };
    try {
      const res = await request(coachUrl, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Content-Encoding": encoding,
          ...(key && { "Setlist-Turn": key }),
          ...(dictionary && { "Setlist-Base": dictionary.key }),
        },
        body: body.buffer as ArrayBuffer,
      });
      metric.status = res.status;
      metric.firstByteMs = Date.now() - start;
      const requestId = res.headers.get("X-Request-ID");
      if (requestId && /^[a-zA-Z0-9_-]{43}$/.test(requestId)) metric.requestId = requestId;
      // Only a missing dictionary or a gateway rollback can ask for a
      // full upload. Both are rejected before contacting the model.
      if (dictionary && (res.status === 409 || res.status === 415)) {
        if (link) link.base = undefined;
        void res.body?.cancel().catch(() => {});
        continue;
      }
      if (res.status === 401) throw Error(rejectSession(token));
      if (!res.ok) throw Error("Kestrel error " + res.status + ". Try again later.");
      const streaming = res.headers.get("Content-Type")?.split(";")[0] === "application/x-ndjson";
      if (key && link && !dictionary) {
        const name = res.headers.get("Setlist-Dictionary");
        const supported = streaming && name && /^v[a-f0-9]{12}$/.test(name) ? name : undefined;
        if (link.supported !== supported) {
          link.supported = supported;
          try { link.remember?.(supported); } catch { /* Optional, like the dictionary itself. */ }
        }
      }
      if (key && link && streaming) {
        const previous = link.base;
        link.base = { key, bytes: source.slice(-32768), expires: Date.now() + 270_000 };
        link.progress({ phase: "thinking" });
        try {
          return await readStream(res, link, metric, start);
        } catch (error) {
          // A lost connection can rejoin this turn, but Kestrel discards a
          // failed generation. In that case prefer the last working base.
          if (error instanceof CoachStreamError && error.status) link.base = previous;
          throw error;
        }
      }
      // Old Kestrel versions ignore the opt-in header and return normal JSON.
      const text = await res.text().catch(() => { throw new CoachStreamError(); });
      metric.decodedReplyBytes = strToU8(text).length;
      return JSON.parse(text);
    } catch (error) {
      if (metric.status === undefined) metric.reason = "network";
      if (error instanceof CoachStreamError) metric.status = error.status;
      if (error instanceof SyntaxError) metric.reason = "json";
      throw error;
    } finally {
      record(metric);
      if (metric.reason === "json") record({ stage: "invalid", reason: "json" });
    }
  }
}
