import type { Plan, Session } from "./training.ts";

export function restSchedule(until: number, exercise: string, next: number) {
  const done = "Set " + next + " · " + exercise;
  return { until, prefix: "Rest ", rows: [{ end: until, label: "Next " + done }], done };
}

export function workoutSchedule(plan?: Plan, session?: Session) {
  if (!session || session.review || session.done.includes(session.current)) return;
  const step = plan?.steps.find(x => x.id === session.current);
  if (!step) return;
  if (session.rest)
    return restSchedule(session.rest, step.label, (session.sets[session.current]?.length ?? 0) + 1);
  const timer = session.timer;
  if (!timer?.until || timer.finished) return;
  const until = timer.until;
  const intervals = timer.intervals ?? [];
  let end = until - intervals.reduce((sum, i) => sum + i.seconds * 1000, 0);
  const rows = intervals.length
    ? intervals.map(i => ({ end: (end += i.seconds * 1000), label: i.label }))
    : [{ end: until, label: timer.label }];
  return { until, rows, done: timer.label + " complete" };
}
