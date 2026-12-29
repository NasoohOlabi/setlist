import type { Grip } from "./ChestPress.ts";
import { resolveMotion, type MotionId } from "./ExerciseScene.ts";

// Metro needs literal paths to bundle the movies for offline playback.
const clips: Partial<Record<MotionId, number>> = {
  calf: require("./assets/demos/calf.mp4"),
  dumbbell: require("./assets/demos/dumbbell.mp4"),
  freePull: require("./assets/demos/freePull.mp4"),
  M912: require("./assets/demos/M912.mp4"),
  M913: require("./assets/demos/M913.mp4"),
  M914: require("./assets/demos/M914.mp4"),
  M915: require("./assets/demos/M915.mp4"),
  M917: require("./assets/demos/M917.mp4"),
  M918: require("./assets/demos/M918.mp4"),
  M924: require("./assets/demos/M924.mp4"),
  M928: require("./assets/demos/M928.mp4"),
  M945: require("./assets/demos/M945.mp4"),
  M949: require("./assets/demos/M949.mp4"),
  M950: require("./assets/demos/M950.mp4"),
  M951: require("./assets/demos/M951.mp4"),
  M953: require("./assets/demos/M953.mp4"),
  M957: require("./assets/demos/M957.mp4"),
  M958: require("./assets/demos/M958.mp4"),
  M959: require("./assets/demos/M959.mp4"),
  M965: require("./assets/demos/M965.mp4"),
  M967: require("./assets/demos/M967.mp4"),
  M969: require("./assets/demos/M969.mp4"),
  M970: require("./assets/demos/M970.mp4"),
  M971: require("./assets/demos/M971.mp4"),
  M979: require("./assets/demos/M979.mp4"),
  M980: require("./assets/demos/M980.mp4"),
  M982: require("./assets/demos/M982.mp4"),
  M983: require("./assets/demos/M983.mp4"),
  M987: require("./assets/demos/M987.mp4"),
  M990: require("./assets/demos/M990.mp4"),
  M991: require("./assets/demos/M991.mp4"),
  M992: require("./assets/demos/M992.mp4"),
  M993: require("./assets/demos/M993.mp4"),
  P914: require("./assets/demos/P914.mp4"),
  P915: require("./assets/demos/P915.mp4"),
  P917: require("./assets/demos/P917.mp4"),
  P919: require("./assets/demos/P919.mp4"),
  P920: require("./assets/demos/P920.mp4"),
  P922: require("./assets/demos/P922.mp4"),
  P924: require("./assets/demos/P924.mp4"),
  P925: require("./assets/demos/P925.mp4"),
  pushup: require("./assets/demos/pushup.mp4"),
  Radiant: require("./assets/demos/Radiant.mp4"),
  walk: require("./assets/demos/walk.mp4"),
};

export function demoClip(id: MotionId, grip: Grip) {
  const key = resolveMotion(id) ?? id;
  if (key === "M970" && grip === "vertical")
    return require("./assets/demos/M970-vertical.mp4") as number;
  return clips[key];
}
