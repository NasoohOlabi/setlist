import { z } from "zod";

// The guide ID is stable across translated Coach labels and plan revisions.
export const guides = {
  lat: [
    "Lat pulldown",
    "Lat machine / Wide bar",
    "Secure your thighs under the pad. Pull the bar toward your upper chest and return slowly without swinging.",
    "N_kTW-coueo",
    /lat.*pull ?down|wide grip pull ?down/,
  ],
  rotaryPress: [
    "Rotary leg press",
    "Technogym Pure Strength Leg Press / Plate loaded / Split silver footplate",
    "Load both sides evenly. Keep hips and back on the pads and both feet flat. Hold the grips. Press with knees tracking over toes, stopping short of lockout. Return slowly before your pelvis starts to roll.",
    "",
    /\bmg5000\b|(?:rotary|pure ?strength|plate loaded).*leg press|leg press.*(?:rotary|pure ?strength|plate loaded)/,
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
  pureCalf: [
    "Plate-loaded calf press",
    "Technogym Pure Strength Calf / Sliding seat",
    "Sit against the back pad and hold the side grips. Place both forefeet on the narrow rail with heels free. Keep knees soft and still. Press through the balls of your feet to slide up, pause, then lower your heels slowly without bouncing.",
    "",
    /^(?:technogym )?(?:pure strength calf|plate loaded calf press)$/,
  ],
  calf: [
    "Seated calf raise",
    "Seated calf raise / Weight stack",
    "Position the pads over your thighs. Raise your heels, pause and lower without bouncing.",
    "paSkfNotQis",
    /seated calf raise/,
  ],
  machineCurl: [
    "Machine biceps curl",
    "Arm curl",
    "Line up elbows with the pivot. Rest upper arms on the pad and curl without lifting your shoulders.",
    "PwlEt3AjNEk",
    /machine.*biceps? curl|biceps? curl machine|arm curl machine/,
  ],
  upperBack: [
    "Upper Back",
    "Technogym Selection / Upper Back",
    "Adjust the seat so the horizontal grips are just below shoulder height. Keep your feet planted and chest against the pad. Take an overhand grip, draw your elbows out and back, then return slowly.",
    "",
    /upper back/,
  ],
  triceps: [
    "Machine triceps extension",
    "Technogym Selection / Arm Extension",
    "Align elbows with the pivot and keep upper arms on the pad. Straighten under control.",
    "uVadjNSTk8Y",
    /machine.*triceps? extension|triceps? extension machine|^arm extension$/,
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
// Legacy guide IDs for the Coach wire format. Catalog eligibility lives in catalog.ts.
export const guideIds: GuideId[] = [
  "extension", "legCurl", "legPress", "rotaryPress", "triceps", "upperBack", "lat", "pureCalf", "walk",
];
export const guideCodes: Partial<Record<GuideId, string>> = { rotaryPress: "MG5000" };
export const guideSchema = z.enum(guideIds);
export function identifyGuide(
  label: string,
  assisted = false,
  suggested?: GuideId,
): GuideId | undefined {
  const name = label.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ");
  if (/\b(rest|recovery|break)\b/.test(name)) return;
  if (/dumbbell|barbell|smith machine|reverse fly/.test(name)) return;
  if (guides.pureCalf[4].test(name.trim())) return "pureCalf";
  if (/calf|calves|m915/.test(name)) return;
  if (suggested === "pureCalf") suggested = undefined;
  if (/leg press/.test(name) && /sled|linear|45\s*(?:degree|\u00b0)|hack|vertical/.test(name)) return;
  if (guides.rotaryPress[4].test(name)) return "rotaryPress";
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
  if (/cable|pulley|rope/.test(name) && !guides.lat[4].test(name)) return;
  if (suggested && guideIds.includes(suggested)) return suggested;
  return guideIds.find((k) => guides[k][4].test(name));
}

// A saved exercise can have a demonstration without being available to
// the Power House plan builder. Only use an exact title outside that gym.
export function displayGuide(label: string, assisted = false, suggested?: GuideId) {
  const match = identifyGuide(label, assisted, suggested);
  if (match) return match;
  const title = label.trim().toLowerCase();
  const exact = (Object.keys(guides) as GuideId[]).find(
    (id) => guides[id][0].toLowerCase() === title,
  );
  return exact === "freePull" && assisted ? "pullup" : exact;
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
