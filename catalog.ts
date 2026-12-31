export const brochure =
  "https://www.innovativefit.com/pdfs/900/Brochure%20-%20Technogym%20Selection.pdf";

// PDF page numbers (the printed folios differ). The brochure assigns no code to Radiant.
// Catalog membership is independent of the equipment enabled for Coach in guides.ts.
function machine(
  name: string,
  page: number,
  group: string,
  movement: string,
  angle = 0.88,
) {
  return { name, page, group, movement, angle };
}
const upper = "Upper body",
  core = "Core",
  legs = "Lower body",
  multi = "Stations",
  benches = "Benches";
const pure = "Pure Strength";
export const catalog = {
  PureChest: machine("Pure Strength chest press", 0, pure, "Press the two plate-loaded handles forward from chest height."),
  PureShoulder: machine("Pure Strength shoulder press", 0, pure, "Drive the two lever arms overhead from shoulder level."),
  PureIncline: machine("Pure Strength incline press", 0, pure, "From the reclined seat, press forward and upward."),
  PureRow: machine("Pure Strength row", 0, pure, "With chest supported, draw the lever handles toward your waist."),
  PureLat: machine("Pure Strength lat pull", 0, pure, "Pull the two overhead levers toward your shoulders."),
  PureCurl: machine("Pure Strength standing leg curl", 0, pure, "Keep the thigh steady and curl one heel back against the roller.", 1.24),
  PureLeg: machine("Pure Strength leg press", 0, pure, "Push the footplate away along the arc of the lever.", 1.2),
  PureLinear: machine("Pure Strength linear leg press", 0, pure, "The loaded sled slides up angled rails as the legs extend.", 1.2),
  M969: machine(
    "Shoulder Press",
    6,
    upper,
    "The two arms rise above the shoulders and return to the start.",
  ),
  M993: machine(
    "Delts Machine",
    6,
    upper,
    "The elbow pads swing out to either side in a lateral raise.",
    0.42,
  ),
  M970: machine(
    "Chest Press",
    6,
    upper,
    "Use the highlighted pair with both hands. Keep your back against the pad, press forward and inward, then return slowly.",
    0.115,
  ),
  M965: machine(
    "Chest Incline",
    7,
    upper,
    "The press follows an upward diagonal from the upper chest.",
  ),
  M913: machine(
    "Pectoral Machine",
    7,
    upper,
    "The forearm pads swing together in front of the chest.",
    0.55,
  ),
  M971: machine(
    "Vertical Traction",
    7,
    upper,
    "Facing out from the backrest, the figure pulls both overhead levers down.",
  ),
  M949: machine(
    "Pulldown",
    8,
    upper,
    "Facing the pivots, the figure pulls the independent arms toward the shoulders.",
    1.24,
  ),
  M914: machine(
    "Pulley",
    8,
    upper,
    "Seated row with the feet braced and the low cable drawn toward the waist.",
    1.31,
  ),
  M992: machine(
    "Arm Curl",
    8,
    upper,
    "The elbows stay supported while the handles curl toward the shoulders.",
    1.18,
  ),
  M945: machine(
    "Arm Extension",
    9,
    upper,
    "The handles swing forward and down as the elbows straighten.",
    1.18,
  ),
  M912: machine(
    "Lat Machine",
    9,
    upper,
    "A wide bar descends toward the upper chest from the overhead pulley.",
  ),
  M957: machine(
    "Abdominal Crunch",
    9,
    core,
    "The shoulder yoke follows the trunk forward while the pelvis stays supported.",
    1.25,
  ),
  M983: machine(
    "Total Abdominal",
    12,
    core,
    "The shoulder pads and lower rollers move toward one another in a combined crunch.",
    1.22,
  ),
  M958: machine(
    "Lower Back",
    12,
    core,
    "The back roller follows the torso as it returns from a forward lean to upright.",
    1.26,
  ),
  M950: machine(
    "Rotary Torso",
    12,
    core,
    "The upper pads turn with the shoulders while the seated lower body stays still.",
    0.56,
  ),
  M946: machine(
    "Upper Back",
    13,
    upper,
    "Keep your chest on the pad and feet planted. Hold the horizontal grips overhand and draw your elbows out and back. Return slowly.",
    0.79,
  ),
  M980: machine(
    "Low Row",
    13,
    upper,
    "Lower pivots guide the handles toward the waist with the elbows close to the sides.",
    1.18,
  ),
  M951: machine(
    "Leg Press",
    13,
    legs,
    "The seat travels back along its rails as the legs press into the footplate.",
    1.02,
  ),
  M991: machine(
    "Leg Extension",
    14,
    legs,
    "The shin roller swings up as both knees extend.",
    1.02,
  ),
  M990: machine(
    "Leg Curl",
    14,
    legs,
    "The lower roller moves back under the seat as the knees bend.",
    1.02,
  ),
  M979: machine(
    "Glute",
    14,
    legs,
    "One thigh drives the padded lever backward while the pelvis rests against the support.",
    1.32,
  ),
  M917: machine(
    "Adductor",
    15,
    legs,
    "The inner thigh pads move toward the center.",
    0.91,
  ),
  M918: machine(
    "Abductor",
    15,
    legs,
    "The knees move apart against the outer thigh pads.",
    0.91,
  ),
  M915: machine(
    "Rotary Calf",
    15,
    legs,
    "The footplate rotates at the ankles while the legs stay extended.",
    1.26,
  ),
  M967: machine(
    "Multi Hip",
    18,
    legs,
    "Example · Standing hip abduction against the side roller.",
    0.52,
  ),
  M982: machine(
    "Cable Jungle",
    18,
    multi,
    "Example · A two-handed pressdown at one of the high pulleys.",
    1.14,
  ),
  M928: machine(
    "Ercolina",
    18,
    multi,
    "Example · Standing curl from the low pulley.",
    1.18,
  ),
  M959: machine(
    "Ercolina Rehab",
    19,
    multi,
    "Example · A single-arm row with the adjustable pulley at elbow height.",
    1.14,
  ),
  M924: machine(
    "Crossover Cables",
    19,
    multi,
    "Example · Both high handles move inward and down in a standing fly.",
    0.35,
  ),
  M987: machine(
    "Easy Chin/Dip",
    19,
    multi,
    "Example · Assisted chin-up with a counterweighted knee platform.",
    0.84,
  ),
  M953: machine(
    "Multipower",
    20,
    multi,
    "Example · The bar follows the vertical guides through a squat.",
    0.95,
  ),
  P919: machine(
    "Incline Bench",
    20,
    benches,
    "Example · Incline barbell press between the rack uprights.",
    1.09,
  ),
  P922: machine(
    "Vertical Bench",
    20,
    benches,
    "Example · Seated overhead barbell press with the back supported.",
    0.91,
  ),
  P924: machine(
    "Horizontal Bench",
    21,
    benches,
    "Example · Flat barbell press with a horizontal back pad.",
    1.12,
  ),
  P914: machine(
    "Flat Bench",
    21,
    benches,
    "Example · Paired dumbbell press lying flat.",
    1.15,
  ),
  P920: machine(
    "Adjustable Bench",
    21,
    benches,
    "Example · Dumbbell press with the backrest set at an incline.",
    1.07,
  ),
  P917: machine(
    "Scott Bench",
    22,
    benches,
    "Example · Preacher curl with the upper arms supported on the sloping pad.",
    1.18,
  ),
  P915: machine(
    "Crunch Bench",
    22,
    benches,
    "Example · A short trunk curl with the lower legs secured by rollers.",
    1.23,
  ),
  P925: machine(
    "Lower Back Bench",
    22,
    benches,
    "Example · The torso hinges over the angled hip support and returns in line with the legs.",
    1.33,
  ),
  Radiant: machine(
    "Radiant",
    24,
    multi,
    "Example · Seated cable press from the two adjustable towers using the integrated bench.",
    0.59,
  ),
};
export type Model = keyof typeof catalog;
export const groups = [upper, core, legs, multi, benches, pure];
// Keep the Next/Previous order identical to the grouped list in both viewers.
export const models = groups.flatMap((group) =>
  (Object.keys(catalog) as Model[]).filter(
    (code) => catalog[code].group === group,
  ),
);
export const gymModels = {
  extension: "M991",
  legCurl: "M990",
  legPress: "M951",
  triceps: "M945",
  upperBack: "M946",
  lat: "M912",
} as const satisfies Record<string, Model>;
export function modelFor(id: string): Model | undefined {
  if (Object.hasOwn(catalog, id)) return id as Model;
  if (Object.hasOwn(gymModels, id))
    return gymModels[id as keyof typeof gymModels];
}

// Ranked by movement, not just body region. Avoid free weights and open cable
// stations as suggestions. A catalog match does not establish gym availability.
export const alternatives: Partial<Record<Model, Model[]>> = {
  P914: ["M970", "M965"],
  P924: ["M970", "M965"],
  P919: ["M965", "M970"],
  P920: ["M965", "M970"],
  P922: ["M969"],
  P917: ["M992"],
  P915: ["M957"],
  P925: ["M958"],
  M970: ["M965"],
  M965: ["M970"],
  M924: ["M913"],
  Radiant: ["M970", "M965"],
  M914: ["M946", "M980"],
  M980: ["M946"],
  M946: ["M914", "M980"],
  M959: ["M946", "M980"],
  M987: ["M912", "M949"],
  M912: ["M949", "M971"],
  M949: ["M912", "M971"],
  M971: ["M912", "M949"],
  PureChest: ["M970", "M965"],
  PureShoulder: ["M969"],
  PureIncline: ["M965", "M970"],
  PureRow: ["M946", "M914"],
  PureLat: ["M912", "M949"],
  PureCurl: ["M990"],
  PureLeg: ["M951", "PureLinear"],
  PureLinear: ["M951", "PureLeg"],
  M969: ["PureShoulder"],
  M913: ["M924"],
  M951: ["PureLeg", "PureLinear"],
  M957: ["P915"],
  M983: ["M957"],
  M982: ["M945"],
  M928: ["M992"],
  M953: ["M951"],
  M967: ["M918"],
  M918: ["M967"],
  M990: ["PureCurl"],
};

// Model codes survive plan edits and offline restarts in the exercise name.
export function modelFromLabel(label: string): Model | undefined {
  const name = label.toLowerCase().replace(/[-_]+/g, " ").trim();
  const code = name.match(/\b[mp]\d{3}\b/)?.[0].toUpperCase();
  if (code && Object.hasOwn(catalog, code)) return code as Model;
  const exact = models.find((id) => catalog[id].name.toLowerCase() === name);
  if (exact) return exact;
  if (
    /\b(fly|flyes|flies|row|pullover|dip|decline|step up|split squat|thrust)\b/.test(
      name,
    )
  )
    return;
  if (/\bincline\b/.test(name) && /\b(bench|press)\b/.test(name)) return "P919";
  if (
    /\b(vertical bench|overhead press|dumbbell shoulder press|barbell shoulder press)\b/.test(
      name,
    )
  )
    return "P922";
  if (
    /\b(flat bench|bench press|dumbbell (chest )?press|flat dumbbell press|flat barbell press|flat chest press)\b/.test(
      name,
    )
  )
    return "P914";
  if (/\b(preacher|dumbbell|barbell) (biceps? )?curl\b/.test(name))
    return "P917";
}

export function machineLabel(code: Model) {
  if (code.startsWith("Pure")) return catalog[code].name;
  return catalog[code].name + " (" + code + ")";
}

const uncertain = new Set<Model>([
  "PureRow", "PureLat", "PureCurl", "M993", "M980", "M979", "M915", "M967",
  "M982", "M928", "M959", "P919", "P922", "P924", "P914", "P920", "P917",
]);
export function availability(id: Model) {
  if (id === "M983" || id === "M950") return "Unavailable";
  if (id === "Radiant") return "Reference only";
  return uncertain.has(id) ? "Not sure" : "Confirmed";
}
export const workoutModels = models.filter(id =>
  ["Confirmed", "Not sure"].includes(availability(id)),
);
// Each row is an editable session. No load defaults across different machines.
export const rotation: { title: string; machines: Model[] }[] = [
  { title: "Push A · Chest and shoulders", machines: ["M970", "M969", "M913", "M982", "P915"] },
  { title: "Pull A · Back and arms", machines: ["M912", "M946", "M992", "M959", "M958"] },
  { title: "Legs A · Horizontal press", machines: ["M951", "M990", "M991", "M917", "M915"] },
  { title: "Push B · Plate-loaded presses", machines: ["PureChest", "PureShoulder", "M924", "M945", "M957"] },
  { title: "Pull B · Rows and pulldowns", machines: ["M971", "PureRow", "M928", "M980", "P925"] },
  { title: "Legs B · Lever press", machines: ["PureLeg", "PureCurl", "M979", "M918", "P914"] },
  { title: "Push C · Incline and delts", machines: ["M965", "P922", "M993", "P924", "P917"] },
  { title: "Pull C · Assisted chin-ups", machines: ["M987", "M914", "PureLat", "P919", "M949"] },
  { title: "Mixed · Sled and presses", machines: ["PureLinear", "PureIncline", "M953", "P920", "M967"] },
];
export function workoutModel(label: string): Model | undefined {
  const name = label.trim().toLowerCase().replace(/\s+/g, " ");
  // Coach often puts the movement after the model, e.g. Pulley (M914) row.
  // Accept only equivalent names, never a code attached to another lift.
  if (/^(?:seated )?pull(?:ey|y) \(m914\) row$/.test(name)) return "M914";
  // Accept both catalog order and the code-first labels used by Coach.
  // Never let a model number override a conflicting movement.
  const prefix = name.match(/^([mp]\d{3})\s+(.+)$/);
  const suffix = name.match(/^(.+?)\s*\(([mp]\d{3})\)$/);
  const code = (prefix?.[1] ?? suffix?.[2])?.toUpperCase();
  const movement = prefix?.[2] ?? suffix?.[1] ?? name;
  let match = models.find(id => catalog[id].name.toLowerCase() === movement);
  if (movement === "horizontal leg press") match = "M951";
  if (/^(?:seated )?pull(?:ey|y) row$/.test(movement) ||
      (code === "M914" && /^(?:seated (?:cable )?row|row|pully)$/.test(movement))) match = "M914";
  if (movement === "pec deck") match = "M913";
  if (movement === "press" && code === "M970") match = "M970";
  if (/^(?:machine biceps? curl|biceps? curl machine)$/.test(movement)) match = "M992";
  if (/^assisted pull[- ]up$/.test(movement)) match = "M987";
  if (movement === "seated leg curl" && code === "M990") match = "M990";
  return code && match !== code ? undefined : match;
}

export function replacementOptions(source?: Model) {
  const ranked = source ? (alternatives[source] ?? []) : [];
  return [
    ...new Set([
      ...ranked.filter(id => workoutModels.includes(id)),
      ...workoutModels.filter(code => code !== source),
    ]),
  ];
}
