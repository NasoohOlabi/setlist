import {
  catalog,
  models,
  modelFor,
  replacementOptions,
  modelFromLabel,
} from "./catalog.ts";
import {
  guideCodes,
  guideIds,
  guides,
  identifyGuide,
  type GuideId,
} from "./guides.ts";

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[-_\s/()]+/g, " ")
    .trim();

// A gym guide can point to a brochure model or have its own animated rig.
function gymEntry(id: GuideId) {
  const [name, setup, movement] = guides[id];
  const model = modelFor(id);
  const code = model ?? guideCodes[id];
  return { id: model ?? id, guide: id, model, name, setup, movement, code };
}
export const gymExercises = guideIds.map(gymEntry);
type Entry = Pick<ReturnType<typeof gymEntry>, "id" | "model" | "code"> & {
  guide?: GuideId;
  name: string;
  setup: string;
  movement: string;
};
export const machines: Entry[] = [
  ...gymExercises,
  ...models
    .filter((model) => !gymExercises.some((item) => item.model === model))
    .map((model) => ({
      id: model,
      model,
      code: model,
      setup: "",
      ...catalog[model],
    })),
];

// Only local catalog entries can become interactive. A bare "row" or
// "pulley" is ambiguous, but model numbers work in any language.
const aliases: Partial<Record<Entry["id"], RegExp>> = {
  M914: /\b(?:(?:seated )?pull(?:ey|y) row|seated cable row)\b/i,
  M946: /\bupper back(?: machine| row)?\b/i,
  M980: /\blow row\b/i,
  M970: /\bchest press(?:es)?\b/i,
  M913: /\b(?:pec deck|pectoral machine|butterfly machine|machine (?:chest )?fly)\b/i,
  M992: /\b(?:machine biceps? curl|arm curl)\b/i,
  M969: /\bshoulder press(?:es)?\b/i,
  M991: /\bleg extensions?\b/i,
  M990: /\bseated leg curls?\b/i,
  M912: /\blat pull ?down\b/i,
  M951: /\bhorizontal leg press\b/i,
  rotaryPress: /\brotary leg press\b/i,
  pureCalf: /\bplate loaded calf press\b/i,
  walk: /\btreadmill\b/i,
};

const mentions = machines.map(item => ({
  item,
  code: item.code && new RegExp("\\b" + item.code + "\\b", "i"),
  name: item.id.startsWith("Pure") ? normalize(item.name) : undefined,
  alias: aliases[item.id],
}));

export function mentionedMachines(text: string) {
  const normalized = normalize(text);
  // Mask ambiguous variants without shifting the positions of later matches.
  const mask = (match: string) => " ".repeat(match.length);
  const plain = normalized
    .replace(/\b(?:dumbbell|barbell|cable|smith machine|plate loaded|incline|decline|pure strength) (?:seated )?(?:chest|shoulder) press(?:es)?\b/g, mask)
    .replace(/\breverse pec deck\b/g, mask);
  const found: { item: Entry; index: number }[] = [];
  for (const { item, code, name, alias } of mentions) {
    const index = Math.min(
      code ? code.exec(normalized)?.index ?? Infinity : Infinity,
      alias?.exec(plain)?.index ?? Infinity,
      name && normalized.includes(name) ? normalized.indexOf(name) : Infinity,
    );
    if (index < Infinity) found.push({ item, index });
  }
  return found.sort((a, b) => a.index - b.index).slice(0, 3).map(({ item }) => item);
}

export function matchesMachine(item: Entry, query: string) {
  const model = item.model && catalog[item.model];
  const words = normalize(
    [
      item.name,
      item.setup,
      item.code,
      item.guide === "pureCalf" && "MG4500",
      item.model === "M913" && "pec deck",
      model && model.name,
      model ? model.group : item.guide === "walk" ? "Cardio" : "Lower body",
      item.guide && "Power House",
      "Technogym",
    ]
      .filter(Boolean)
      .join(" "),
  );
  return normalize(query)
    .split(" ")
    .every((part) => words.includes(part));
}

export function machineResults(
  query: string,
  gymOnly: boolean,
  swapLabel?: string,
) {
  const sourceGuide = swapLabel && identifyGuide(swapLabel);
  const allowed =
    swapLabel === undefined
      ? models
      : replacementOptions(
          modelFor(sourceGuide || "") ?? modelFromLabel(swapLabel),
        );
  return machines.filter(
    (item) =>
      (swapLabel === undefined || item.guide !== "walk") &&
      (!gymOnly || item.guide) &&
      (!sourceGuide || item.guide !== sourceGuide) &&
      (!item.model || allowed.includes(item.model)) &&
      matchesMachine(item, query),
  );
}
