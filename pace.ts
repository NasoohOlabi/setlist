import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import { z } from "zod";

export const nowMs = () => Effect.runSync(Clock.currentTimeMillis);
export const checkInMs = 120_000;
const millis = z.number().int().nonnegative();
export const effort = z.object({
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
  | { type: "finish"; restSeconds: number; kg?: number | null };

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
        if (event.type === "leave" || event.type === "skip") return { history };
        if (event.type === "start")
          return { ...pace, history, started: pace.started ?? now };
        history.push({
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
export function elapsed(start: number, end: number) {
  const s = Math.floor(Math.max(0, end - start) / 1000);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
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
