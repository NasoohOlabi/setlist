import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Ref from "effect/Ref";

// A synchronous commit is the only writer. Publish the snapshot only after
// SQLite succeeds. In-flight requests must re-read it before applying a reply.
export function durableState<A>(load: () => A, persist: (value: A) => void) {
  const state = Ref.makeUnsafe(Effect.runSync(Effect.sync(load)));
  const listeners = new Set<() => void>();
  const get = () => Effect.runSync(Ref.get(state));
  return {
    get,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    commit(next: A, save = persist) {
      Effect.runSync(
        Effect.gen(function* () {
          yield* Effect.sync(() => save(next));
          yield* Ref.set(state, next);
          yield* Effect.sync(() => {
            for (const listener of listeners) listener();
          });
        }),
      );
    },
  };
}

export function schedule(delay: number, run: () => void) {
  const fiber = Effect.runFork(
    Effect.andThen(Effect.sleep(delay), Effect.sync(run)),
  );
  return () => {
    Effect.runFork(Fiber.interrupt(fiber));
  };
}

export function requestReply<A>(
  request: (signal: AbortSignal) => Promise<A>,
  timeout = 90000,
  signal?: AbortSignal,
) {
  return Effect.runPromise(
    Effect.tryPromise({ try: request, catch: (error) => error }).pipe(
      Effect.timeout(timeout),
      Effect.match({
        onFailure: (error) => ({ ok: false as const, error }),
        onSuccess: (value) => ({ ok: true as const, value }),
      }),
    ),
    { signal },
  ).then((result) => {
    if (!result.ok) throw result.error;
    return result.value;
  });
}
