import { nextExercise, type Message } from "./training.ts";

const workoutQuestions = [
  { label: "Sets left", prompt: "How many sets left?" },
  { label: "Rep target", prompt: "What's my rep target?" },
  { label: "Next exercise", prompt: "What's my next exercise?" },
];
const restTimers = [60, 90, 120].map(seconds => ({
  label: "Rest " + seconds + "s", prompt: "Rest " + seconds + " seconds",
}));

export type QuickQuestion = { label: string; prompt: string; answer?: string };

export function quickQuestions(messages: Message[], active: Message | undefined, offline: boolean): QuickQuestion[] {
  // These readouts do not insert messages, even while a turn is in flight.
  // A timer creates an actual card and must still respect outbox ordering.
  if (active?.session) return workoutQuestions.flatMap(choice => {
    const answer = localCoach([active], choice.prompt);
    return answer ? [{ ...choice, answer: answer.content }] : [];
  });
  return offline && !messages.some(m => m.pending) ? restTimers : [];
}

// Only answer unambiguous commands and facts already on this phone.
// Advice, edits and anything that might refer to a queued message go to Coach.
export function localCoach(messages: Message[], text: string): Message | undefined {
  if (messages.some(m => m.pending)) return;
  // Identification only. Leave prescriptions, swaps and follow-up commands to Coach.
  const compareRows = /^(?:show me|which|what are|compare) (?:the |my )?(?:different )?(?:seated )?row(?:ing)? (?:machines|exercises|options)(?: at my gym)?[.?!]?$/i;
  const describeRow = /^(?:there(?:'s| is)|i(?:'m| am) thinking of) a(?:n exercise (?:with|like) a)? (?:seated )?row[.?!]?$/i;
  if (compareRows.test(text) || describeRow.test(text))
    return {
      role: "assistant",
      content: "What do you pull? A low cable toward your waist (M914), wide handles with your chest supported (M946), or low handles by your sides (M980)?",
    };
  const active = messages.findLast(m => m.session && m.plan);
  if (active?.session && active.plan) {
    const session = active.session;
    const step = active.plan.steps.find(s => s.id === session.current);
    if (!step || session.review || session.done.includes(session.current)) return;
    const arabicQuestion = /[\u0600-\u06ff]/.test(text);
    if (/^(?:what(?:[’']s| is) (?:my |the )?next exercise|(?:شو|ما هو) (?:التمرين|تمرين) (?:التالي|اللي بعده))[؟?]?$/i.test(text)) {
      const next = nextExercise(active.plan, session);
      return { role: "assistant", content: next
        ? (arabicQuestion ? "التمرين التالي · " : "Next exercise · ") + next.label
        : (arabicQuestion ? "هذا آخر تمرين في الخطة." : "This is the last exercise in your plan.") };
    }
    if (step.kind !== "sets" || step.target == null) return;
    if (step.repsPerSet && /^(?:what(?:[’']s| is) my rep target|how many reps (?:are )?(?:planned|prescribed)(?: per set)?|كم (?:عدة|تكرار) (?:بالخطة|بكل مجموعة))[؟?]?$/i.test(text)) {
      return { role: "assistant", content: step.label + " · " + step.repsPerSet +
        (arabicQuestion ? " تكرار لكل مجموعة." : " reps per set.") };
    }
    if (/^(?:what(?:[’']s| is) (?:my |the )?planned rest(?: time)?|كم (?:ثانية )?الراحة (?:بالخطة|بين المجموعات))[؟?]?$/i.test(text)) {
      return { role: "assistant", content: step.label + " · " + (step.restSeconds ?? 60) +
        (arabicQuestion ? " ثانية راحة بين المجموعات." : " seconds of rest between sets.") };
    }
    const english = /^how many sets (?:do i have )?(?:left|remaining)(?: (?:here|on this exercise))?\??$/i;
    const arabic = /^(?:كم|قديش) (?:مجموعة|مجموعات|جولة|جولات) (?:باقي|بقي|ضل|ضلت|متبقية)[؟?]?$/;
    if (!english.test(text) && !arabic.test(text)) return;
    const done = session.sets[session.current]?.length ?? 0;
    const left = Math.max(0, step.target - done);
    return {
      role: "assistant",
      content: arabic.test(text)
        ? step.label + " · أنجزت " + done + " من " + step.target + "، باقي " + left + "."
        : step.label + " · " + done + " of " + step.target + " sets done, " + left + " left.",
    };
  }
  const normalized = text.replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660));
  const command = /^(?:rest|timer|(?:start|set) (?:a )?(?:rest )?timer|راحة|مؤقت|استراحة)(?: for)?\s+(\d{1,4})\s*(s|sec(?:ond)?s?|m|min(?:ute)?s?|ثانية|ثواني?|دقيقة|دقائق)[.!]?$/i.exec(normalized);
  if (!command) return;
  const seconds = Number(command[1]) * (/^[mد]/i.test(command[2]) ? 60 : 1);
  if (seconds < 1 || seconds > 3600) return;
  const label = /[\u0600-\u06ff]/.test(normalized) ? "راحة" : "Rest";
  return { role: "assistant", content: label, widget: { kind: "timer", label, target: seconds } };
}
