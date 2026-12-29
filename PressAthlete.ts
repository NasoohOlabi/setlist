import * as T from "three";
import { inflateSync } from "fflate";
import { toByteArray } from "base64-js";
import { packed, vertices } from "./assets/press-athlete.ts";
import type { Grip } from "./ChestPress.ts";
import { studioTexture } from "./PressStudio.ts";
import { fabric } from "./assets/press-fabric.ts";

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);

// Shape the head in bind space, so the live guide and Blender exports use
// the same face without changing the skeleton, neck or contact points.
function sculptHead(p: Float32Array, i: number, surface: number) {
  const x = p[i],
    y = p[i + 1],
    z = p[i + 2];
  const side = Math.abs(x);
  const fade = T.MathUtils.smoothstep;
  if (surface === 4) {
    const crest = fade(y, 1.335, 1.403) * fade(z, -0.07, 0.095);
    p[i] += 0.016 * crest;
    p[i + 1] += crest * (0.023 + x * 0.15);
    p[i + 2] += 0.009 * crest;
  } else if (surface === 5) {
    p[i + 1] += 0.004 * fade(side, 0.009, 0.04) + x * 0.019;
    p[i + 2] += 0.001;
  } else if (surface === 6) {
    const jaw =
      fade(y, 1.15, 1.186) * (1 - fade(y, 1.204, 1.26)) * fade(z, 0.008, 0.07);
    p[i] *= 1 + jaw * 0.16;
    p[i + 1] -= jaw * 0.009;
    p[i + 2] += jaw * 0.009 * (1 - fade(side, 0.017, 0.053));
    const cheek = fade(side, 0.02, 0.05) * fade(z, 0.05, 0.11);
    p[i + 2] += 0.004 * cheek * (1 - fade(Math.abs(y - 1.265), 0, 0.02));
  }
}

function athleteMesh() {
  const bytes = inflateSync(toByteArray(packed));
  const geo = new T.BufferGeometry();
  const positions = Float32Array.from(
    new Int16Array(bytes.buffer, 0, vertices * 3),
    (x) => x / 16000,
  );
  const colors = new Float32Array(vertices * 3);
  const color = new T.Color();
  for (let i = 0; i < colors.length; i += 3) {
    const j = vertices * 6 + i;
    color
      .setRGB(
        bytes[j] / 255,
        bytes[j + 1] / 255,
        bytes[j + 2] / 255,
        T.SRGBColorSpace,
      )
      .toArray(colors, i);
  }
  geo.setAttribute("position", new T.BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  geo.setAttribute(
    "skinIndex",
    new T.BufferAttribute(bytes.subarray(9 * vertices, 13 * vertices), 4),
  );
  geo.setAttribute(
    "skinWeight",
    new T.BufferAttribute(
      bytes.subarray(13 * vertices, 17 * vertices),
      4,
      true,
    ),
  );
  geo.setAttribute(
    "uv",
    new T.BufferAttribute(
      new Uint16Array(bytes.slice(17 * vertices, 21 * vertices).buffer),
      2,
      true,
    ),
  );
  const normal = new Float32Array(3 * vertices);
  const finish = new Float32Array(2 * vertices);
  for (let i = 0; i < vertices; i++) {
    const j = 21 * vertices + 5 * i;
    for (let k = 0; k < 3; k++) normal[3 * i + k] = (bytes[j + k] - 128) / 127;
    finish[2 * i] = bytes[j + 3];
    finish[2 * i + 1] = bytes[j + 4] / 255;
    // Blend the neck into the head bone without moving the collar.
    if (finish[2 * i] >= 4 && positions[3 * i + 1] > 1.12) {
      sculptHead(positions, 3 * i, finish[2 * i]);
      const w = Math.round(
        255 * T.MathUtils.smoothstep(positions[3 * i + 1], 1.12, 1.19),
      );
      geo.attributes.skinIndex.setXYZW(i, 0, 7, 0, 0);
      geo.attributes.skinWeight.setXYZW(i, 1 - w / 255, w / 255, 0, 0);
    }
  }
  geo.setAttribute("normal", new T.BufferAttribute(normal, 3));
  geo.setAttribute("finish", new T.BufferAttribute(finish, 2));
  geo.setIndex(
    new T.BufferAttribute(
      new Uint16Array(bytes.slice(26 * vertices).buffer),
      1,
    ),
  );
  const mesh = new T.SkinnedMesh(
    geo,
    new T.MeshStandardMaterial({
      vertexColors: true,
      map: studioTexture(fabric, 512, 1280),
      roughness: 0.78,
      side: T.DoubleSide,
    }),
  );
  const breath = { value: 0 };
  // Keep the material details attached to the bind pose as the shoulders move.
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.breath = breath;
    shader.vertexShader =
      "attribute vec2 finish; varying vec2 surfaceInfo; uniform float breath; varying vec3 rest;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         rest=position;
         surfaceInfo=finish;
         if(finish.x<1.5){
           float chest=smoothstep(.70,.96,position.y)*(1.-smoothstep(.97,1.12,position.y))*smoothstep(.0,.11,position.z);
           transformed.z+=breath*.009*chest;
           transformed.x+=breath*position.x*.021*chest;
         }`,
      );
    shader.fragmentShader =
      "varying vec2 surfaceInfo; varying vec3 rest;\n" +
      shader.fragmentShader
        .replace("#include <map_fragment>", "")
        .replace(
          "#include <color_fragment>",
          `
      #include <color_fragment>
      float kind=surfaceInfo.x, ao=surfaceInfo.y;
      float fleck=fract(sin(dot(floor(rest*1350.),vec3(13.13,77.13,47.41)))*4375.1);
      if(kind<2.5) {
        vec3 cloth=texture2D(map,vec2(vMapUv.x,.60+vMapUv.y*.40)).rgb;
        diffuseColor.rgb*=mix(vec3(.32),vec3(1.05),cloth)*(.84+.25*fleck);
      }
      if(kind<1.5 && rest.z>.065) {
        vec2 mark=rest.xy-vec2(.082,.958);
        mark.x-=mark.y*.34;
        if (abs(mark.y)<.009 && abs(mark.x)<.023 && mod(mark.x+.023,.016)<.011)
          diffuseColor.rgb=vec3(.78,.89,.93);
        float piping=abs(abs(rest.x)-.123-(1.042-rest.y)*.45);
        if (piping<.0016 && rest.y>.92) diffuseColor.rgb*=.53;
      } else if (kind>2.5 && kind<3.5) {
        vec3 shoe=texture2D(map,vec2(vMapUv.x*.5,.4+.2*vMapUv.y)).rgb;
        diffuseColor.rgb=shoe*ao*vec3(.9,.95,1.);
        if(rest.y<-.367)diffuseColor.rgb=vec3(.47)*ao;
        if(rest.y>-.268)diffuseColor.rgb*=.17;
      } else if (kind>3.5 && kind<4.5) {
        diffuseColor.rgb=texture2D(map,vec2(.5+vMapUv.x*.5,.4+.2*vMapUv.y)).rgb*vec3(.40,.28,.21)*ao;
      } else if (kind>5.5) {
        // The large face island occupies a quarter of the original UV range.
        vec2 face=(vMapUv-vec2(.75,.34375))*4.;
        if(min(face.x,face.y)>.01 && max(face.x,face.y)<.99 && rest.y>1.16){
          vec3 skin=texture2D(map,face*vec2(1.,.4)).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,skin*vec3(.83,.62,.48)*ao*ao,.86);
        }
        float x=abs(rest.x);
        float beard=smoothstep(.018,.041,rest.z)*(1.-smoothstep(.07,.08,x))
          *smoothstep(1.141,1.167,rest.y)*(1.-smoothstep(1.207,1.214,rest.y-14.*x*x));
        float upperLip=(1.-smoothstep(.022,.032,x))*(1.-smoothstep(.003,.007,abs(rest.y-1.236+6.*x*x)))*smoothstep(.103,.12,rest.z);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.039,.023,.017)*(.42+fleck),max(beard,upperLip)*.96);
        diffuseColor.rgb*=.96+.08*fleck;
      }
    `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
        #include <roughnessmap_fragment>
        if(kind>5.5)roughnessFactor=.60+.08*fleck;
        if(kind>3.5 && kind<4.5)roughnessFactor=.61;
      `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
        if(kind>5.5) outgoingLight+=diffuseColor.rgb*vec3(.075,.028,.021)*ao;
        outgoingLight=outgoingLight/(1.+.54*outgoingLight);
        #include <opaque_fragment>
      `,
        );
  };
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  const bones = Array.from({ length: 15 }, () => new T.Bone());
  mesh.add(...bones);
  mesh.bind(new T.Skeleton(bones));
  return { mesh, breath };
}

// Construct a rotation from a bone direction and a second axis controlling roll.
function orientation(z: T.Vector3, reference: T.Vector3) {
  z.normalize();
  const x = reference.clone().cross(z).normalize();
  return new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(x, z.clone().cross(x), z),
  );
}

function rig(scene: T.Scene) {
  const { mesh, breath } = athleteMesh();
  scene.add(mesh);
  const head = mesh.skeleton.bones[7];

  const eyes = new T.SphereGeometry(1, 20, 16);
  for (const s of [-1, 1]) {
    for (const [radius, depth, z, color] of [
      [0.0128, 0.0128, 0.111, 0xb9ac9c],
      [0.0058, 0.002, 0.123, 0x43554a],
      [0.0027, 0.001, 0.1248, 0x100e0c],
    ]) {
      const eye = new T.Mesh(
        eyes,
        new T.MeshStandardMaterial({ color, roughness: 0.38 }),
      );
      eye.scale.set(radius, radius, depth);
      eye.position.set(s * (radius < 0.01 ? 0.0297 : 0.0293), 1.2927, z);
      head.add(eye);
    }
  }
  return { mesh, breath, head, bones: mesh.skeleton.bones };
}

export function createAthlete(scene: T.Scene) {
  const { mesh, breath, head, bones } = rig(scene);
  const neck = v(0, 1.16, 0.007);
  for (const s of [-1, 1]) {
    poseLeg(
      bones,
      s,
      v(s * 0.11, 0.57, 0.031),
      v(s * 0.193, 0.526, 0.445),
      v(s * 0.228, 0.092, 0.524),
      v(s * 0.14, 0, 1),
    );
  }
  function arm(s: number) {
    const shoulder = v(s * 0.189, 1.038, -0.007),
      elbow = v(s * 0.357, 0.845, -0.01),
      wrist = v(s * 0.492, 0.716, 0.182);
    const upper = elbow.clone().sub(shoulder),
      lower = wrist.clone().sub(elbow);
    const u = upper.length(),
      l = lower.length();
    const upperBind = orientation(upper.clone(), lower).invert();
    const lowerBind = orientation(
      lower.clone(),
      upper.clone().negate(),
    ).invert();
    const handBind = orientation(
      v(s * 0.433, -0.469, 0.77),
      v(-s * 0.504, 0.581, 0.638),
    ).invert();
    const first = s === 1 ? 1 : 4;
    function place(
      index: number,
      origin: T.Vector3,
      p: T.Vector3,
      q: T.Quaternion,
    ) {
      const bone = mesh.skeleton.bones[first + index];
      bone.quaternion.copy(q);
      bone.position.copy(p).sub(origin.clone().applyQuaternion(q));
    }
    return (center: T.Vector3, axis: T.Vector3, grip: Grip) => {
      // Thumb points inward on the upper bar and upward on the lower handle.
      const thumb = axis.clone().normalize();
      const direction = v(-s * 0.13, grip === "vertical" ? -0.02 : 0.12, 1)
        .projectOnPlane(thumb)
        .normalize();
      const hand = orientation(direction, thumb);
      const target = center
        .clone()
        .sub(v(-s * 0.032, 0.001, 0.085).applyQuaternion(hand));
      const root = v(s * 0.189, 1.038, -0.007);
      const line = target.clone().sub(root);
      const d = line.length();
      line.normalize();
      const along = (u * u - l * l + d * d) / (2 * d);
      const pole = v(s * (grip === "vertical" ? 0.52 : 1), -0.87, -1.02)
        .projectOnPlane(line)
        .normalize();
      const joint = root
        .clone()
        .addScaledVector(line, along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, u * u - along * along)));
      const a = joint.clone().sub(root),
        b = target.clone().sub(joint);
      place(0, shoulder, root, orientation(a.clone(), b).multiply(upperBind));
      place(
        1,
        elbow,
        joint,
        orientation(b.clone(), a.negate()).multiply(lowerBind),
      );
      place(2, wrist, target, hand.multiply(handBind));
    };
  }
  const left = arm(1),
    right = arm(-1);
  return {
    breathe(progress: number) {
      breath.value = 1 - progress;
      head.rotation.x = 0.066 + 0.035 * progress;
      head.position
        .copy(neck)
        .sub(neck.clone().applyQuaternion(head.quaternion));
    },
    set visible(show: boolean) {
      mesh.visible = show;
    },
    pose(s: number, center: T.Vector3, axis: T.Vector3, grip: Grip) {
      (s === 1 ? left : right)(center, axis, grip);
    },
  };
}

type V = T.Vector3;
const right = v(1, 0, 0),
  up = v(0, 1, 0),
  forward = v(0, 0, 1);

// A frame with the segment as its third column. Mapping one such frame onto
// another scales only the length of the bone, preserving the limb's thickness.
function segment(a: V, b: V, roll: V) {
  const z = b.clone().sub(a);
  const x = roll.clone().cross(z).normalize();
  const y = z.clone().cross(x).normalize();
  return new T.Matrix4().makeBasis(x, y, z).setPosition(a);
}
function setBone(bone: T.Bone, matrix: T.Matrix4) {
  bone.matrixAutoUpdate = false;
  bone.matrix.copy(matrix);
  bone.matrixWorldNeedsUpdate = true;
}
function rigid(origin: V, target: V, rotation: T.Quaternion) {
  return new T.Matrix4()
    .makeRotationFromQuaternion(rotation)
    .setPosition(target.clone().sub(origin.clone().applyQuaternion(rotation)));
}

// Both legs share the equipment's actual pivots. A foot can turn out on a
// platform, rotate with a shin roller, or remain planted while the seat moves.
function poseLeg(
  bones: T.Bone[],
  s: number,
  hip: V,
  knee: V,
  ankle: V,
  toe: V,
) {
  const first = s === 1 ? 8 : 11;
  const h = v(s * 0.11, 0.57, 0.03),
    k = v(s * 0.153, 0.145, 0.065),
    a = v(s * 0.2, -0.296, 0.053);
  const yaw = Math.abs(toe.x) > 0.0001 ? Math.atan2(toe.x, toe.z) : 0;
  const lateral = right.clone().applyAxisAngle(up, yaw);
  function legFrame(start: V, end: V, axis: V) {
    return segment(start, end, end.clone().sub(start).cross(axis));
  }
  setBone(
    bones[first],
    legFrame(hip, knee, lateral).multiply(legFrame(h, k, right).invert()),
  );
  setBone(
    bones[first + 1],
    legFrame(knee, ankle, lateral).multiply(legFrame(k, a, right).invert()),
  );
  const foot = orientation(toe.clone(), toe.clone().cross(lateral));
  setBone(bones[first + 2], rigid(a, ankle, foot));
}

export function movingAthlete(scene: T.Scene) {
  const { mesh, breath, head, bones } = rig(scene);
  // The trouser fabric compresses over the seat at large hip angles. Keep
  // its inner layer opaque when both thigh weights pull apart.
  const lining = new T.Mesh(
    new T.SphereGeometry(1, 24, 16),
    new T.MeshStandardMaterial({ color: 0x171b22, roughness: 0.89 }),
  );
  lining.scale.set(0.144, 0.091, 0.106);
  lining.position.set(0, 0.569, 0.024);
  lining.castShadow = lining.receiveShadow = true;
  bones[14].add(lining);
  const hipBind = v(0, 0.57, 0.03),
    chestBind = v(0, 1.038, -0.007),
    neck = v(0, 1.16, 0.007);
  const spineBind = segment(hipBind, chestBind, forward).invert();
  function arm(s: number) {
    const shoulder = v(s * 0.189, 1.038, -0.007),
      elbow = v(s * 0.357, 0.845, -0.01),
      wrist = v(s * 0.492, 0.716, 0.182);
    const upperBind = segment(
      shoulder,
      elbow,
      wrist.clone().sub(elbow),
    ).invert();
    const lowerBind = segment(
      elbow,
      wrist,
      shoulder.clone().sub(elbow),
    ).invert();
    const handBind = orientation(
      v(s * 0.433, -0.469, 0.77),
      v(-s * 0.504, 0.581, 0.638),
    ).invert();
    const first = s === 1 ? 1 : 4;
    return (a: V, b: V, center: V, thumb: V, pole: V, hinge?: V) => {
      const grip = thumb.clone().normalize();
      const direction = center.clone().sub(b).normalize();
      // Project onto the grip plane for a straight wrist. If the forearm
      // follows the handle, use its own axis and roll the thumb instead.
      if (Math.abs(direction.dot(grip)) < 0.88) direction.projectOnPlane(grip);
      else grip.copy(pole).negate().projectOnPlane(direction);
      if (grip.lengthSq() < 1e-8) grip.copy(right);
      const hand = orientation(direction, grip);
      const target = center
        .clone()
        .sub(v(-s * 0.032, 0.001, 0.085).applyQuaternion(hand));
      const upper = b.clone().sub(a),
        lower = target.clone().sub(b);
      // Use the IK pole before applying the wrist offset. A fully extended
      // arm still has a stable elbow plane, even as the fingers turn.
      const normal = hinge ?? center.clone().sub(a).cross(pole).normalize();
      setBone(
        bones[first],
        segment(a, b, upper.cross(normal)).multiply(upperBind),
      );
      setBone(
        bones[first + 1],
        segment(b, target, lower.cross(normal)).multiply(lowerBind),
      );
      setBone(bones[first + 2], rigid(wrist, target, hand.multiply(handBind)));
    };
  }
  const leftArm = arm(1),
    rightArm = arm(-1);
  return {
    mesh,
    torso(
      hip: V,
      shoulders: V,
      front: V,
      progress: number,
      nod = 0,
      pelvisTilt = 0,
    ) {
      breath.value = 1 - progress;
      const body = segment(hip, shoulders, front).multiply(spineBind);
      setBone(bones[0], body);
      // The waistband stays with the pelvis as the ribcage curls or rotates.
      setBone(
        bones[14],
        rigid(
          hipBind,
          hip,
          new T.Quaternion().setFromAxisAngle(right, pelvisTilt),
        ),
      );
      const q = new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().extractRotation(body),
      );
      q.multiply(
        new T.Quaternion().setFromAxisAngle(right, nod + 0.018 * progress),
      );
      setBone(head, rigid(neck, neck.clone().applyMatrix4(body), q));
    },
    leg(s: number, h: V, k: V, a: V, toe = forward) {
      poseLeg(bones, s, h, k, a, toe);
    },
    arm(s: number, a: V, b: V, center: V, thumb: V, pole: V, hinge?: V) {
      (s === 1 ? leftArm : rightArm)(a, b, center, thumb, pole, hinge);
    },
  };
}
