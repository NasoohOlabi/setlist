import type { Message, Widget } from "./training.ts";
import type { CoachEvent } from "./diagnostics.ts";

// This is a chat transcript. Do not spread persisted objects into the output.
// Free-form text may still contain personal information.
function redact(text: string) {
  return text
    .replace(/\bBearer\s+[^\s"',]+/gi, "Bearer [redacted]")
    .replace(/\b(?:sk-[\w-]{8,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, "[redacted]")
    .replace(/((?:access[_-]?token|refresh[_-]?token|token|password|api[_-]?key|client_secret|authorization)["']?\s*[:=]\s*["']?)[^\s"'&,]+/gi, "$1[redacted]");
}

function card({ kind, label, target, repsPerSet }: Widget) {
  return { kind, label: redact(label), target, repsPerSet };
}

export function coachExport(day: string, chat: Message[], events: CoachEvent[]) {
  // Workout dates use a fixed zone. Chat days follow the device, including DST.
  const midnight = new Date(day + "T00:00:00");
  const next = new Date(midnight);
  next.setDate(next.getDate() + 1);
  next.setHours(0, 0, 0, 0);
  const selected = ({ at }: { at?: number }) =>
    typeof at === "number" && at >= midnight.getTime() && at < next.getTime();
  return {
    version: 1,
    day,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    messages: chat.filter(selected).sort((a, b) => a.at! - b.at!).map(
      ({ at, role, content, photo, audio, pending, plan, widget, cardUnavailable, archived }) => ({
        at, role, content: redact(content), cardUnavailable, archived,
        hasPhoto: !!photo, hasAudio: !!audio?.length,
        pending: pending && {
          id: pending.id, state: pending.state, model: pending.model, retries: pending.retries,
        },
        widget: widget && card(widget),
        plan: plan && {
          title: redact(plan.title), date: plan.date,
          steps: plan.steps.map(step => ({
            ...card(step), id: step.id, kg: step.kg, restSeconds: step.restSeconds,
          })),
        },
      }),
    ),
    events: events.filter(selected).sort((a, b) => a.at - b.at).map(
      ({ at, messageId, stage, status, reason, field, elapsedMs }) =>
        ({ at, messageId, stage, status, reason, field, elapsedMs }),
    ),
  };
}
