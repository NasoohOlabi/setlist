import { z } from "zod";

// The guide ID is stable across translated Coach labels and plan revisions.
export const guides = {
  ropePushdown: [
    "Rope pushdown",
    "High pulley / Rope",
    "Face the stack. Keep elbows by your ribs, press down, then return slowly.",
    "NIodhHkli2Y",
    /rope.*(?:push ?down|press ?down)|(?:push ?down|press ?down).*rope/,
  ],
  pushdown: [
    "Triceps pushdown",
    "High pulley / Bar",
    "Stand close with elbows at your sides. Press the bar down without swinging your shoulders.",
    "XR84Qb2PqNo",
    /push ?down|triceps? press ?down/,
  ],
  curl: [
    "Cable curl",
    "Low pulley / Bar",
    "Stand tall facing the stack. Curl with palms up and elbows still. Lower under control.",
    "85kXYq7Ssh4",
    /cable.*curl|curl.*(?:cable|pulley)/,
  ],
  facePull: [
    "Face pull",
    "Face-height pulley / Rope",
    "Step back with soft knees. Pull toward your face, separating the rope ends beside your ears.",
    "0Po47vvj9g4",
    /face ?pull/,
  ],
  fly: [
    "Cable fly",
    "Two pulleys / Handles",
    "Stand between the towers with one foot forward. Bring the handles together with soft elbows. Return slowly.",
    "QcTcWpkn_bw",
    /cable.*(?:fly|flie|cross ?over)|cross ?over/,
  ],
  lateral: [
    "Cable lateral raise",
    "Low pulley / Handle",
    "Stand side-on. Hold the handle with the outside hand and raise your arm out to shoulder height without shrugging.",
    "Z5FA9aq3L6A",
    /cable.*lateral raise|lateral raise.*cable/,
  ],
  crunch: [
    "Kneeling cable crunch",
    "High pulley / Rope",
    "Kneel facing the stack. Hold the rope beside your head and bring your ribs toward your pelvis without pulling on your neck.",
    "NJQROeaBiVE",
    /(?:rope|cable).*crunch/,
  ],
  row: [
    "Seated cable row",
    "Low row / Close handle",
    "Brace your feet. With a steady torso, pull toward your lower ribs and reach forward slowly.",
    "AlFIcH6rfa8",
    /(?:seated cable|low pulley|cable|pulley) row|seated row/,
  ],
  lat: [
    "Lat pulldown",
    "Lat machine / Wide bar",
    "Secure your thighs under the pad. Pull the bar toward your upper chest and return slowly without swinging.",
    "N_kTW-coueo",
    /lat.*pull ?down|wide grip pull ?down/,
  ],
  legPress: [
    "Horizontal leg press",
    "Horizontal press / Weight stack",
    "Adjust the seat so your back stays supported. Push through both feet with knees tracking over toes. Keep knees soft.",
    "8ZrJ8Q9SNbY",
    /leg press/,
  ],
  chest: [
    "Chest press",
    "Chest press",
    "Set handles near mid-chest. Keep your back against the pad, press forward, then return slowly.",
    "n1Dyy3De1Rc",
    /chest press|machine bench press/,
  ],
  extension: [
    "Leg extension",
    "Technogym Selection / Leg extension",
    "Align knees with the machine pivot. Position the roller above the ankles and straighten smoothly.",
    "2lvdnQg04PM",
    /leg extensions?|knee extensions?/,
  ],
  legCurl: [
    "Seated leg curl",
    "Technogym Selection / Leg curl",
    "Align knees with the pivot. Secure the thigh pad and draw heels under the seat without lifting your hips.",
    "IOufFLwNOTU",
    /(?:leg|hamstring) curl/,
  ],
  shoulder: [
    "Shoulder press",
    "Shoulder press",
    "Start with handles around shoulder level. Press up with your back supported. Lower slowly.",
    "c3Z8NXdcvEs",
    /shoulder press|machine overhead press/,
  ],
  pullup: [
    "Assisted pull-up",
    "Assisted pull-up",
    "Use the steps and stable grips to mount the pad. More assistance makes the pull easier. Pull up smoothly and dismount carefully.",
    "aYPEH4WRo9Q",
    /assisted.*pull ?up|pull ?up.*assist/,
  ],
  abs: [
    "Abdominal crunch",
    "Abdominal crunch",
    "Adjust the seat and pads to your height. Curl your ribs toward your hips and return slowly.",
    "rha2lXRJau8",
    /ab(?:dominal)? crunch|crunch machine/,
  ],
  pec: [
    "Pec deck",
    "Pec deck",
    "Set the handles near chest height. Keep a gentle elbow bend as you bring your arms together.",
    "re5b8m-FJio",
    /pec deck|butterfly|machine (?:chest )?fly/,
  ],
  walk: [
    "Treadmill",
    "Treadmill",
    "Attach the safety clip and start slowly. Slow to an easy walk for two minutes before stopping.",
    "8nIZsFfvKpM",
    /treadmill/,
  ],
  calf: [
    "Seated calf raise",
    "Seated calf raise / Weight stack",
    "Position the pads over your thighs. Raise your heels, pause and lower without bouncing.",
    "paSkfNotQis",
    /seated calf raise/,
  ],
  straight: [
    "Straight-arm pulldown",
    "High pulley / Bar",
    "Hinge slightly and keep your arms long. Sweep the bar down to your thighs without swinging.",
    "3ikjqmJZ0U8",
    /straight arm.*pull ?down/,
  ],
  overhead: [
    "Overhead rope extension",
    "Cable station / Rope",
    "Face away in a staggered stance. Keep upper arms steady and extend your elbows without arching your back.",
    "mRozZKkGIfg",
    /overhead.*(?:rope|cable|triceps?)|rope.*overhead/,
  ],
  cablePress: [
    "Standing cable chest press",
    "Two pulleys / Handles",
    "Set handles near chest level. Face away with staggered feet and press forward without twisting.",
    "QhxFLOiNN8g",
    /cable.*chest press|chest press.*cable/,
  ],
  hammer: [
    "Cable hammer curl",
    "Low pulley / Rope",
    "Hold the ends with palms facing each other. Curl with your elbows at your sides and lower slowly.",
    "PslvRTdHJHY",
    /rope.*curl|(?:cable.*hammer|hammer.*cable).*curl/,
  ],
  machineCurl: [
    "Machine biceps curl",
    "Arm curl",
    "Line up elbows with the pivot. Rest upper arms on the pad and curl without lifting your shoulders.",
    "PwlEt3AjNEk",
    /machine.*biceps? curl|biceps? curl machine|arm curl machine/,
  ],
  triceps: [
    "Machine triceps extension",
    "Arm extension",
    "Align elbows with the pivot and keep upper arms on the pad. Straighten under control.",
    "uVadjNSTk8Y",
    /machine.*triceps? extension|triceps? extension machine/,
  ],
  dumbbell: [
    "Dumbbell curl",
    "Dumbbells",
    "Keep elbows near your sides. Curl the weights without rocking back, then lower slowly.",
    "XE_pHwbst04",
    /dumbbell.*curl/,
  ],
  pushup: [
    "Push-up",
    "Floor",
    "Keep your trunk steady. Lower your chest between your hands, then push the floor away.",
    "WDIpL0pjun0",
    /push ?up/,
  ],
  freePull: [
    "Pull-up",
    "Pull-up bar",
    "Use a secure bar. Pull without swinging and return under control.",
    "wuVnNxxk63Q",
    /pull ?up/,
  ],
} as const;
export type GuideId = keyof typeof guides;
export const guideIds = Object.keys(guides) as GuideId[];
export const guideSchema = z.enum(guideIds);
export const cableIds: GuideId[] = [
  "ropePushdown",
  "pushdown",
  "curl",
  "facePull",
  "fly",
  "lateral",
  "crunch",
  "straight",
  "overhead",
  "cablePress",
  "hammer",
];
export function identifyGuide(
  label: string,
  assisted = false,
  suggested?: GuideId,
): GuideId | undefined {
  const name = label.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ");
  if (/\b(rest|recovery|break)\b/.test(name)) return;
  if (/dumbbell|barbell|smith machine|reverse fly/.test(name))
    return /dumbbell (?:biceps? )?curl/.test(name) ? "dumbbell" : undefined;
  // A cable inside a selectorized machine does not imply a free pulley attachment.
  if (
    /plate loaded|45\s*(?:degree|\u00b0)|sled leg press|ankle (?:strap|cuff)|(?:standing|lying|prone).*?(?:leg|hamstring).*?(?:curl|extension)/.test(
      name,
    )
  )
    return;
  if (/\b(?:m991|d6991)\d*\b|(?:leg|knee) (?:cable )?extensions?\b/.test(name))
    return "extension";
  if (/\b(?:m990|d6990)\d*\b|(?:leg|hamstring) (?:cable )?curls?\b/.test(name))
    return "legCurl";
  if (/leg press/.test(name)) return "legPress";
  if (/seated calf raise/.test(name)) return "calf";
  if (/pull ?up/.test(name)) {
    if (/unassisted|without assistance/.test(name)) return "freePull";
    if (assisted || /assist/.test(name)) return "pullup";
  }
  if (suggested && Object.hasOwn(guides, suggested)) return suggested;
  return [
    ...new Set<GuideId>([
      "hammer",
      "straight",
      "cablePress",
      "overhead",
      ...guideIds,
    ]),
  ].find((k) => guides[k][4].test(name));
}

export const selectionModels: Partial<Record<GuideId, string>> = {
  extension: "M991",
  legCurl: "M990",
};
export const stackDiagrams: GuideId[] = [
  "extension",
  "legCurl",
  "legPress",
  "calf",
];
