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
