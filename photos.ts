import type { GuideId } from "./guides.ts";
export const photos: Partial<Record<GuideId, [number, number]>> = {
  lat: [
    require("./assets/exercises/wide_grip_lat_pulldown_0.jpg"),
    require("./assets/exercises/wide_grip_lat_pulldown_1.jpg"),
  ],
  legPress: [
    require("./assets/exercises/legPress_0.png"),
    require("./assets/exercises/legPress_1.png"),
  ],
  chest: [
    require("./assets/exercises/machine_bench_press_0.jpg"),
    require("./assets/exercises/machine_bench_press_1.jpg"),
  ],
  extension: [
    require("./assets/exercises/extension_0.png"),
    require("./assets/exercises/extension_1.png"),
  ],
  legCurl: [
    require("./assets/exercises/legCurl_0.png"),
    require("./assets/exercises/legCurl_1.png"),
  ],
  shoulder: [
    require("./assets/exercises/machine_shoulder_military_press_0.jpg"),
    require("./assets/exercises/machine_shoulder_military_press_1.jpg"),
  ],
  pullup: [
    require("./assets/exercises/pullups_0.jpg"),
    require("./assets/exercises/pullups_1.jpg"),
  ],
  abs: [
    require("./assets/exercises/ab_crunch_machine_0.jpg"),
    require("./assets/exercises/ab_crunch_machine_1.jpg"),
  ],
  pec: [
    require("./assets/exercises/butterfly_0.jpg"),
    require("./assets/exercises/butterfly_1.jpg"),
  ],
  walk: [
    require("./assets/exercises/walking_treadmill_0.jpg"),
    require("./assets/exercises/walking_treadmill_1.jpg"),
  ],
  calf: [
    require("./assets/exercises/calf_0.png"),
    require("./assets/exercises/calf_1.png"),
  ],
  machineCurl: [
    require("./assets/exercises/machine_bicep_curl_0.jpg"),
    require("./assets/exercises/machine_bicep_curl_1.jpg"),
  ],
  triceps: [
    require("./assets/exercises/machine_triceps_extension_0.jpg"),
    require("./assets/exercises/machine_triceps_extension_1.jpg"),
  ],
  dumbbell: [
    require("./assets/exercises/dumbbell_bicep_curl_0.jpg"),
    require("./assets/exercises/dumbbell_bicep_curl_1.jpg"),
  ],
  pushup: [
    require("./assets/exercises/pushups_0.jpg"),
    require("./assets/exercises/pushups_1.jpg"),
  ],
  freePull: [
    require("./assets/exercises/pullups_0.jpg"),
    require("./assets/exercises/pullups_1.jpg"),
  ],
};
