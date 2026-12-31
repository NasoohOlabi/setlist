import type { Plan, Session } from "./training.ts";
import type { Pace } from "./pace.ts";

export function restSchedule(until: number, start: number) {
  return { kind: "Rest", until, rows: [{ start, end: until }] };
}

function strengthClock(pace?: Pace) {
  if (pace?.started != null) return { kind: "Set", since: pace.started };
  const last = pace?.history.at(-1);
  return last ? { kind: "Between sets", since: last.restEnded ?? last.finished } : { kind: "Workout" };
}

export type TrackerClock = {
  until: number;
  sets: number[];
  target?: string;
  pace?: Pace;
  rest?: string;
};

export function trackerSchedule(tracker: TrackerClock) {
  const { pace, until, sets, target } = tracker;
  if (target && sets.length >= +target) return;
  if (until)
    return restSchedule(until, pace?.history.at(-1)?.finished ?? until - Number(tracker.rest || 60) * 1000);
  if (sets.length || pace?.started != null || pace?.parts?.length) return strengthClock(pace);
}

export function workoutSchedule(plan?: Plan, session?: Session) {
  if (!session || session.review || session.done.includes(session.current)) return;
  const step = plan?.steps.find(x => x.id === session.current);
  if (!step) return;
  const pace = session.pace?.[session.current];
  if (session.rest)
    return restSchedule(session.rest, pace?.history.at(-1)?.finished ?? session.rest - (step.restSeconds ?? 60) * 1000);
  const timer = session.timer;
  if (!timer || timer.finished) return strengthClock(pace);
  if (!timer.until) return { kind: "Paused", paused: timer.value ?? timer.target ?? 0 };
  const until = timer.until;
  const intervals = timer.intervals ?? [];
  let end = until - intervals.reduce((sum, i) => sum + i.seconds * 1000, 0);
  const rows = intervals.length
    ? intervals.map(i => {
        const start = end;
        end += i.seconds * 1000;
        return { start, end };
      })
    : [{ start: until - (timer.target ?? step.target ?? 0) * 1000, end: until }];
  return { kind: "Timer", until, rows };
}
