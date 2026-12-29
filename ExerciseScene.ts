import { pureCalfScene } from "./PureCalf.ts";
import { rotaryPress } from "./RotaryPress.ts";
import * as T from "three";
import { catalog, modelFor, type Model } from "./catalog.ts";
import type { GuideId } from "./guides.ts";
import { selectionScene } from "./SelectionScene.ts";
import { machineScene } from "./MachineScene.ts";
import { chestPress, pressCamera, type Grip } from "./ChestPress.ts";

export type MotionId = Model | GuideId;
// Keep legacy plan identifiers connected to the same rigs as the catalog.
const aliases = {
  chest: "M970",
  shoulder: "M969",
  pullup: "M987",
  abs: "M957",
  pec: "M913",
  machineCurl: "M992",
} as const satisfies Partial<Record<GuideId, Model>>;
export function resolveMotion(id: MotionId) {
  return (
    modelFor(id) ??
    (Object.hasOwn(aliases, id)
      ? aliases[id as keyof typeof aliases]
      : undefined)
  );
}

export function defaultAngle(id: MotionId) {
  const model = resolveMotion(id);
  if (model) return catalog[model].angle;
  return id === "freePull"
    ? 2.45
    : id === "dumbbell"
      ? 0.53
      : id === "pushup"
        ? 1.23
        : 1.09;
}
export function exerciseCamera(id: MotionId, t: number, detail = false) {
  if (resolveMotion(id) === "M970") return pressCamera(t, detail);
  const phase = Math.PI * t;
  return {
    angle: defaultAngle(id) + 0.165 * Math.sin(phase),
    elevation: (id === "pushup" ? 0.23 : 0.14) + 0.035 * Math.cos(phase),
  };
}
export function createExerciseScene(
  id: MotionId,
  aspect: number,
  renderer: Pick<T.WebGLRenderer, "render" | "dispose">,
  endFrame: () => void,
) {
  const scene = new T.Scene();
  const model = resolveMotion(id);
  const pose =
    id === "pureCalf" ? pureCalfScene(scene) :
    id === "rotaryPress" ? rotaryPress(scene) :
    model === "M970"
      ? chestPress(scene)
      : model === "M990" || model === "M991" || model === "M951"
        ? selectionScene(scene, model === "M990", model === "M951")
        : machineScene(scene, model ?? id);
  return {
    draw(
      t: number,
      angle: number,
      elevation: number,
      figure: boolean,
      grip?: Grip,
      detail?: boolean,
    ) {
      renderer.render(
        scene,
        pose(t, angle, elevation, figure, aspect, grip, detail),
      );
      endFrame();
    },
    dispose() {
      if (scene.background instanceof T.Texture) scene.background.dispose();
      const materials = new Set<T.Material>();
      const geometries = new Set<T.BufferGeometry>();
      scene.traverse((obj) => {
        if (obj instanceof T.SkinnedMesh) obj.skeleton.dispose();
        if (obj instanceof T.DirectionalLight) obj.shadow.dispose();
        if (obj instanceof T.Mesh) {
          geometries.add(obj.geometry);
          materials.add(obj.material);
        }
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => {
        if (m instanceof T.MeshStandardMaterial) m.map?.dispose();
        m.dispose();
      });
      renderer.dispose();
    },
  };
}
