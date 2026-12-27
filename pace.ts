import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import { z } from "zod";

export const nowMs = () => Effect.runSync(Clock.currentTimeMillis);
export const checkInMs = 120_000;
const millis = z.number().int().nonnegative();
const part = z.object({
  kg: z.number().nonnegative(),
  reps: z.number().int().positive(),
});
export type Part = z.infer<typeof part>;
export function partLabel(parts: Part[]) {
  return parts.map((p) => p.reps + " reps @ " + p.kg + " kg").join(" + ");
}
export function finishLoad(
  parts: Part[] | undefined,
  reps: number,
  kg?: number | null,
) {
  if (!parts?.length) return { reps, kg: kg ?? undefined };
  const all = [...parts, part.parse({ reps, kg })];
  return {
    reps: all.reduce((total, x) => total + x.reps, 0),
    kg: undefined,
    parts: all,
  };
}
export const effort = z.object({
  parts: z.array(part).min(2).optional(),
  started: millis.optional(),
  finished: millis,
  reason: z.string().max(200).optional(),
  restUntil: millis.optional(),
  restEnded: millis.optional(),
  skipped: z.boolean().optional(),
  kg: z.number().nonnegative().nullable(),
});
export type Effort = z.infer<typeof effort>;
export type Pace = {
  parts?: Part[];
  started?: number;
  reason?: string;
  history: (Effort | null)[];
};
export type Event =
  | { type: "start" }
  | { type: "skip" }
  | { type: "leave" }
  | { type: "undo" }
  | { type: "extend"; ms: number }
  | { type: "reason"; text: string }
  | { type: "split"; part: Part }
  | { type: "undoSplit" }
  | { type: "finish"; parts?: Part[]; restSeconds: number; kg?: number | null };

// Persist absolute times. A delayed render, background pause or process restart
// must never count as a clock tick or silently invent a set start.
export function transition(
  pace: Pace,
  event: Event,
  clock = Clock.currentTimeMillis,
) {
  return Effect.gen(function* () {
    const now = yield* clock;
    const history = [...pace.history];
    const last = history.at(-1);
    const resting = last && last.restUntil != null && last.restEnded == null;
    switch (event.type) {
      case "split":
        return {
          ...pace,
          parts: [...(pace.parts ?? []), part.parse(event.part)],
        };
      case "undoSplit":
        return { ...pace, parts: pace.parts?.slice(0, -1) };
      case "undo":
        return { history: history.slice(0, -1) };
      case "reason":
        return { ...pace, reason: event.text.slice(0, 200) };
      case "extend":
        if (resting)
          history[history.length - 1] = {
            ...last,
            restUntil: last.restUntil! + event.ms,
          };
        return { ...pace, history };
      case "skip":
      case "leave":
      case "start":
      case "finish":
        if (resting && event.type !== "finish") {
          const ended = Math.max(last.finished, now);
          history[history.length - 1] = {
            ...last,
            restEnded: ended,
            skipped: ended < last.restUntil!,
          };
        }
        if (event.type === "leave" || event.type === "skip")
          return { history, parts: pace.parts };
        if (event.type === "start")
          return { ...pace, history, started: pace.started ?? now };
        history.push({
          ...(event.parts ? { parts: event.parts } : {}),
          started: pace.started,
          finished: now,
          kg: event.kg ?? null,
          reason: pace.reason || undefined,
          restUntil:
            event.restSeconds > 0 ? now + event.restSeconds * 1000 : undefined,
        });
        return { history };
    }
  });
}

export function recordEvent(
  pace: Pace | undefined,
  count: number,
  event: Event,
  at?: number,
): Pace {
  return Effect.runSync(
    transition(
      pace ?? { history: Array(count).fill(null) },
      event,
      at === undefined ? Clock.currentTimeMillis : Effect.succeed(at),
    ),
  );
}
export function clock(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function elapsed(start: number, end: number) {
  return clock(Math.floor(Math.max(0, end - start) / 1000));
}

// All mounted clocks share one interruptible fiber.
const listeners = new Set<() => void>();
let ticker: Fiber.Fiber<never> | undefined;
export function subscribeClock(tick: () => void) {
  listeners.add(tick);
  ticker ??= Effect.runFork(
    Effect.forever(
      Effect.andThen(
        Effect.sleep(500),
        Effect.sync(() => {
          for (const listener of listeners) listener();
        }),
      ),
    ),
  );
  return () => {
    listeners.delete(tick);
    if (!listeners.size && ticker) {
      Effect.runFork(Fiber.interrupt(ticker));
      ticker = undefined;
    }
  };
}
