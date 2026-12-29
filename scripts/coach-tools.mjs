import { z } from "zod";
import { proposal, planAction, widgetSpec, draftEntry, coachDictionary } from "../training.ts";
import { writeFileSync } from "node:fs";

// Generated from the same schemas used to validate Coach replies on the phone.
export const coachTools = [
  {
    type: "function",
    name: "propose_memory",
    description:
      "Suggest one short preference for user approval only when explicitly asked to remember it. This cannot save data.",
    strict: false,
    parameters: z.toJSONSchema(proposal, { target: "draft-7" }),
  },
  {
    type: "function",
    name: "plan",
    description:
      "Create or revise the workout card. Include a short reply and every step in order. For a speed or phase breakdown use timer intervals. Timer targets are seconds, sets targets are set counts with repsPerSet, counter targets are reps or null for open reps.",
    strict: false,
    parameters: z.toJSONSchema(planAction, { target: "draft-7" }),
  },
  {
    type: "function",
    name: "widget",
    description:
      "Show a training card. Target is seconds for timer, sets for sets, reps or null for an open-ended counter. Use intervals for a timed breakdown.",
    strict: false,
    parameters: z.toJSONSchema(widgetSpec, { target: "draft-7" }),
  },
  {
    type: "function",
    name: "draft",
    description: "Propose one completed exercise for user review.",
    strict: false,
    parameters: {
      type: "object",
      properties: {
        workout: z.toJSONSchema(draftEntry, { target: "draft-7" }),
      },
      required: ["workout"],
    },
  },
];
if (import.meta.main) {
  const json = JSON.stringify(coachTools, null, 2) + "\n";
  if (process.argv[2]) writeFileSync(process.argv[2], json);
  else process.stdout.write(json);
  if (process.argv[3]) writeFileSync(process.argv[3], coachDictionary);
}
