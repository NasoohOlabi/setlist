import * as T from "three";

type V = T.Vector3;
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const silver = 0xc3c6bd,
  rubber = 0x151619,
  shell = 0x232528,
  chrome = 0x898e90;
const sides = [-1, 1];

// Vertical bearings below the elbows let the arms sweep out as the user rows.
export function upperBackLever(s: number, p: number) {
  const pivot = v(s * 0.225, 0.752, 0.235);
  const angle = s * (0.23 + 1.49 * p);
  const hand = pivot
    .clone()
    .add(v(0, 0.247, 0.39).applyAxisAngle(v(0, 1), angle));
  return { pivot, angle, hand };
}

export function upperBackFrame(
  p: number,
  rod: (a: V, b: V, radius: number, color: number) => void,
  box: (
    at: V,
    w: number,
    h: number,
    d: number,
    color: number,
    tilt?: number,
  ) => T.Mesh,
  tube: (points: V[], radius: number, color: number) => T.Mesh,
) {
  const disc = (at: V, axis: V, radius: number, color: number) =>
    rod(at.clone().sub(axis), at.clone().add(axis), radius, color);
  const x = -0.96;
  // Broad shroud parallel to the user's sagittal plane, with exposed selector and guides.
  box(v(x - 0.04, 0.785, 0.29), 0.22, 1.39, 0.705, rubber);
  box(v(x + 0.075, 0.855, 0.29), 0.04, 1.18, 0.62, shell);
  for (const dx of [-0.145, 0.145]) {
    const rail = x + dx;
    tube(
      [
        v(rail, 0.04, -0.126),
        v(rail, 1.34, -0.126),
        v(rail, 1.49, -0.085),
        v(rail, 1.54, 0.035),
        v(rail, 1.54, 0.545),
        v(rail, 1.49, 0.665),
        v(rail, 1.34, 0.706),
        v(rail, 0.04, 0.706),
      ],
      0.042,
      silver,
    );
    for (const z of [-0.126, 0.706])
      disc(v(rail, 0.026, z), v(0, 0.026), 0.062, rubber);
  }
  box(v(x, 1.504, 0.29), 0.356, 0.167, 0.56, shell);
  box(v(x + 0.182, 1.5, 0.29), 0.014, 0.128, 0.344, rubber);
  box(v(x + 0.191, 1.536, 0.29), 0.006, 0.014, 0.124, 0xd8ae42);
  for (const z of [0.103, 0.477])
    rod(v(x + 0.132, 0.126, z), v(x + 0.132, 1.43, z), 0.012, chrome);
  for (let i = 0; i < 12; i++) {
    const y = 0.144 + 0.031 * i + (i >= 8 ? 0.22 * p : 0);
    box(v(x + 0.116, y, 0.29), 0.119, 0.029, 0.44, rubber);
    box(v(x + 0.177, y, 0.29), 0.006, 0.017, 0.041, chrome);
    if (i === 8) disc(v(x + 0.2, y, 0.29), v(0.026), 0.018, 0xffbd19);
  }
  const pulley = (at: V, axis: V) => {
    disc(at, axis, 0.066, rubber);
    disc(at, axis.clone().multiplyScalar(1.13), 0.056, chrome);
    disc(at, axis.clone().multiplyScalar(1.25), 0.013, shell);
  };
  pulley(v(x + 0.15, 1.437, 0.62), v(0.031));
  pulley(v(x + 0.15, 0.631, 0.62), v(0.031));
  rod(
    v(x + 0.15, 0.5 + 0.22 * p, 0.29),
    v(x + 0.15, 1.39, 0.29),
    0.005,
    rubber,
  );
  rod(v(x + 0.15, 1.39, 0.29), v(x + 0.15, 1.497, 0.62), 0.005, rubber);
  rod(v(x + 0.15, 1.437, 0.68), v(x + 0.15, 0.631, 0.68), 0.005, rubber);

  // The seat slides on the same upright that carries the chest bolster.
  tube(
    [
      v(x, 0.076, 0.706),
      v(-0.69, 0.076, 0.79),
      v(-0.15, 0.076, 0.79),
      v(0, 0.076, 0.72),
      v(0, 0.076, 0.31),
    ],
    0.048,
    silver,
  );
  rod(v(0, 0.045, 0.31), v(0, 0.901, 0.31), 0.05, silver);
  disc(v(0, 0.024, 0.31), v(0, 0.024), 0.075, rubber);
  box(v(0.05, 0.242, 0.31), 0.008, 0.29, 0.021, shell);
  rod(v(0, 0.343, 0.31), v(0, 0.399, -0.077), 0.036, shell);
  disc(v(0.073, 0.34, 0.31), v(0.032), 0.019, 0xf6b918);
  const seat = box(v(0, 0.439, 0), 0.431, 0.093, 0.37, rubber);
  if (!seat.geometry.userData.tapered) {
    const pos = seat.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getZ(i) / 0.37 + 0.5;
      pos.setX(i, pos.getX(i) * (1 - 0.59 * t * t));
      pos.setY(i, pos.getY(i) + 0.016 * (pos.getX(i) / 0.216) ** 2);
    }
    seat.geometry.computeVertexNormals();
    seat.geometry.userData.tapered = true;
  }
  rod(v(0, 0.898, 0.31), v(0, 0.898, 0.221), 0.038, chrome);
  box(v(0, 0.899, 0.232), 0.196, 0.212, 0.049, shell, 0.07);
  box(v(0, 0.899, 0.182), 0.213, 0.228, 0.076, rubber, 0.07);
  tube(
    [
      v(x + 0.14, 0.625, 0.62),
      v(-0.62, 0.625, 0.69),
      v(-0.16, 0.625, 0.69),
      v(0, 0.625, 0.62),
      v(0, 0.625, 0.31),
    ],
    0.033,
    silver,
  );
  disc(v(-0.53, 0.657, 0.69), v(0, 0.035), 0.019, shell);
  pulley(v(-0.53, 0.691, 0.69), v(0, 0.022));
  rod(v(x + 0.15, 0.691, 0.62), v(-0.53, 0.691, 0.63), 0.005, rubber);
  for (const s of sides) {
    const { pivot, angle, hand } = upperBackLever(s, p);
    tube(
      [
        v(0, 0.733, 0.31),
        v(s * 0.137, 0.733, 0.31),
        v(s * 0.225, 0.733, 0.28),
        v(s * 0.225, 0.733, 0.235),
      ],
      0.036,
      silver,
    );
    disc(pivot, v(0, 0.08), 0.046, shell);
    pulley(v(pivot.x, 0.691, pivot.z), v(0, 0.018));
    rod(v(-0.53, 0.691, 0.75), v(pivot.x, 0.691, 0.295), 0.005, rubber);
    const arm = tube(
      [
        v(),
        v(-s * 0.044, 0.045, 0.13),
        v(-s * 0.083, 0.084, 0.316),
        v(-s * 0.064, 0.106, 0.384),
        v(0, 0.107, 0.39),
      ],
      0.029,
      silver,
    );
    arm.position.copy(pivot);
    arm.rotation.y = angle;
    // A swivelling grip carrier keeps the overhand grip transverse through the pull.
    const tip = hand.clone().add(v(0, -0.14));
    disc(tip, v(0, 0.028), 0.036, shell);
    const neck = tube(
      [
        v(),
        v(-s * 0.097, 0, 0),
        v(-s * 0.131, 0.032, 0),
        v(-s * 0.131, 0.113, 0),
        v(-s * 0.108, 0.14, 0),
        v(-s * 0.085, 0.14, 0),
      ],
      0.014,
      silver,
    );
    neck.position.copy(tip);
    disc(hand, v(0.102), 0.019, rubber);
    disc(hand.clone().add(v(s * 0.1)), v(0.005), 0.022, shell);
  }
}
