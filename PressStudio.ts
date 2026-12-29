import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as T from "three";
import { inflateSync } from "fflate";
import { toByteArray } from "base64-js";
import { gym } from "./assets/press-gym.ts";

// The offline Expo renderer has no DOM image decoder. Both sources use RGB8.
export function studioTexture(packed: string, width: number, height: number) {
  const data = inflateSync(toByteArray(packed));
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
    pixels[j] = data[i];
    pixels[j + 1] = data[i + 1];
    pixels[j + 2] = data[i + 2];
    pixels[j + 3] = 255;
  }
  const map = new T.DataTexture(pixels, width, height);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Strip lights and window banks reflected in the powder coat and machined edges.
export function finishFrame(material: T.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float strip=exp(-abs(r.x+.50)*32.)+.50*exp(-abs(r.z-.24)*42.);
      float pane=smoothstep(.78,.97,dot(r,normalize(vec3(-1.,.55,.14))));
      float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      vec3 windowLight=vec3(.46,.72,1.)*(strip*.57+pane*1.25+rim*.36);
      vec3 practical=vec3(.76,.39,.17)*smoothstep(.88,.96,r.x)*exp(-abs(r.y)*4.);
      outgoingLight+=(windowLight+practical)*metalnessFactor;
      outgoingLight*=.975+.05*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      outgoingLight=outgoingLight/(1.+.66*outgoingLight);
      #include <opaque_fragment>
    `,
    );
  };
}

export function gymStudio(scene: T.Scene, press = true) {
  const room = studioTexture(gym, 960, 400);
  room.wrapS = T.MirroredRepeatWrapping;
  room.flipY = false;
  scene.background = room;
  scene.add(new T.HemisphereLight(0xc0d8f6, 0xb7a392, 0.42));
  function light(
    x: number,
    y: number,
    z: number,
    color: number,
    intensity: number,
  ) {
    const l = new T.DirectionalLight(color, intensity);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  }
  const key = light(-3.2, 4.0, 2.9, 0xffe6d0, 2.65);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    left: -1.55,
    right: 1.55,
    bottom: -1.5,
    top: 2.1,
    near: 1,
    far: 12,
  });
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.002;
  key.shadow.bias = -0.00015;
  light(-3, 2, -4, 0x88cfff, 4.1);
  light(3.2, 1.3, -3.3, 0xff9951, 3.1);
  light(1, 1, 3, 0xc0d9fc, 0.68);

  // The actual floor follows the equipment in 3D and dissolves into the distant room.
  const floor = new T.MeshStandardMaterial({
    color: 0x292f35,
    roughness: 0.82,
    transparent: true,
    depthWrite: false,
  });
  const shoeContact = { value: 1 };
  floor.onBeforeCompile = (shader) => {
    shader.uniforms.shoeContact = shoeContact;
    shader.vertexShader =
      "varying vec2 tile;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n tile=position.xy*vec2(1.,-1.);",
      );
    shader.fragmentShader =
      `
      varying vec2 tile;
      uniform float shoeContact;
      float pool(vec2 p, vec2 radius) {
        vec2 d=(tile-p)/radius;
        return exp(-dot(d,d));
      }
    ` +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      float shade=${
        press
          ? `.56*pool(vec2(-.26,.04),vec2(.75,.59))
        +.83*pool(vec2(-.71,0.),vec2(.15,.55))
        +.76*pool(vec2(.0,.0),vec2(.15,.48))
        +.52*pool(vec2(-.31,.82),vec2(.23,.084))
        +shoeContact*pool(vec2(.237,.587),vec2(.074,.159))
        +shoeContact*pool(vec2(-.237,.587),vec2(.074,.159))`
          : `.84*pool(vec2(0.,0.),vec2(.58,.78))+.26*pool(vec2(0.,0.),vec2(1.34,.83))`
      };
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      float shine=pool(vec2(-1.,.6),vec2(.5,2.));
      vec2 seam=abs(fract(tile+.12)-.5);
      outgoingLight=(outgoingLight*.43+vec3(.012,.030,.048)*shine+vec3(.028,.011,.006)*pool(vec2(.92,.9),vec2(.32,1.8)))*max(.036,1.-shade)*(.88+.24*grain);
      outgoingLight*=.7+.3*smoothstep(0.,.004,min(seam.x,seam.y));
      diffuseColor.a=1.-smoothstep(.97,2.95,length(tile));
      #include <opaque_fragment>
    `,
      );
  };
  floor.customProgramCacheKey = () => (press ? "press-floor" : "gym-floor");
  const plane = new T.Mesh(new T.PlaneGeometry(7, 7), floor);
  plane.rotation.x = -Math.PI / 2;
  plane.receiveShadow = true;
  scene.add(plane);
  return (
    angle: number,
    elevation: number,
    aspect: number,
    detail: boolean,
    figure: boolean,
  ) => {
    shoeContact.value = figure ? 1 : 0;
    const height = detail ? 0.62 : 0.93;
    const width = Math.min(1.05, (height * aspect) / 2.0);
    // Keep the horizon behind the subject during pans and let the floor fill high views.
    room.repeat.set(width, -height);
    room.offset.set(
      0.46 + 0.21 * Math.sin(angle) - width * 0.5,
      0.47 + height * 0.5 + (elevation - 0.07) * 1.15,
    );
  };
}

// Fit the union of the rep's key poses. Use depth as well as width and
// height so near handles stay inside the frame during a camera orbit.
export function fitCamera(bounds: T.Box3[]) {
  const camera = new T.PerspectiveCamera(26, 1, 0.05, 40);
  const target = new T.Vector3(),
    direction = new T.Vector3();
  const view = new T.Box3(),
    box = new T.Box3();
  let lastAngle = NaN,
    lastElevation = NaN;
  return (angle: number, elevation: number, aspect: number) => {
    if (
      angle === lastAngle &&
      elevation === lastElevation &&
      aspect === camera.aspect
    )
      return camera;
    lastAngle = angle;
    lastElevation = elevation;
    direction
      .set(Math.sin(angle), Math.tan(elevation), Math.cos(angle))
      .normalize();
    camera.position.copy(direction);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    view.makeEmpty();
    for (const b of bounds)
      view.union(box.copy(b).applyMatrix4(camera.matrixWorldInverse));
    view.getCenter(target);
    const tangent = Math.tan(T.MathUtils.degToRad(camera.fov * 0.5));
    let distance = 0;
    for (const b of bounds) {
      box.copy(b).applyMatrix4(camera.matrixWorldInverse);
      const min = box.min,
        max = box.max;
      const half = Math.max(
        (target.x - min.x) / aspect,
        (max.x - target.x) / aspect,
        target.y - min.y,
        max.y - target.y,
      );
      distance = Math.max(distance, max.z - target.z + (half * 1.09) / tangent);
    }
    target.applyMatrix4(camera.matrixWorld);
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return camera;
  };
}

// Bake the rigid details on each moving assembly into one draw call per finish.
export function batch(group: T.Group) {
  const finishes = new Map<T.Material, T.BufferGeometry[]>();
  for (const mesh of group.children) {
    if (!(mesh instanceof T.Mesh)) continue;
    mesh.updateMatrix();
    const part = mesh.geometry.index
      ? mesh.geometry.toNonIndexed()
      : mesh.geometry;
    part.applyMatrix4(mesh.matrix);
    if (!finishes.has(mesh.material)) finishes.set(mesh.material, []);
    finishes.get(mesh.material)!.push(part);
  }
  group.remove(...group.children.filter((child) => child instanceof T.Mesh));
  finishes.forEach((parts, material) => {
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
}
