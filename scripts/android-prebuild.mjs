import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

function nativeInputs(root, release) {
  const file = path => new URL(path, root);
  const read = path => readFileSync(file(path));
  const { expo } = JSON.parse(read("app.json"));
  const lock = JSON.parse(read("package-lock.json"));
  const version = expo.version;
  delete expo.version;
  delete lock.version;
  delete lock.packages[""].version;
  const hash = createHash("sha256").update(JSON.stringify([release, expo, lock]));
  const plugins = readdirSync(file("scripts/")).filter(name => /^with-.*\.cjs$/.test(name)).sort();
  const resources = readdirSync(root).filter(name => /\.wav$|^icon\.png$/.test(name)).sort();
  for (const path of ["app.config.js", "ui/tokens.json", ...plugins.map(name => "scripts/" + name), ...resources])
    hash.update(path).update(read(path));
  const nativeFiles = readdirSync(file("scripts/")).filter(name => name.endsWith(".kt")).sort();
  const serviceHash = createHash("sha256");
  for (const name of nativeFiles) serviceHash.update(name).update(read("scripts/" + name));
  const service = serviceHash.digest();
  return { structure: hash.digest("hex"), version, service };
}

// Release numbers change both app.json and the root lockfile entries.
// Gradle tracks the versioned manifest itself. Reuse an existing native
// cache across JS-only releases, including tags pushed straight after merge.
export function androidCacheKey(root) {
  const { structure, service } = nativeInputs(root, true);
  const hash = createHash("sha256").update(structure).update(service);
  for (const path of ["scripts/android-prebuild.mjs", "scripts/build-android.mjs", "metro.config.cjs"])
    hash.update(readFileSync(new URL(path, root)));
  return "android-arm64-jdk17-v2-" + hash.digest("hex");
}

if (import.meta.main) console.log(androidCacheKey(new URL("../", import.meta.url)));

// Expo merges intent filters and RN only keys autolinking on the lockfile.
// Reusing native output across package IDs leaves both OAuth schemes and a
// stale BuildConfig reference. Version bumps can be applied in place.
export function prebuildAndroid(root, { release, clean }, run) {
  const file = path => new URL(path, root);
  const read = path => readFileSync(file(path));
  const { structure, version, service } = nativeInputs(root, release);
  const content = createHash("sha256").update(version).update(service).digest("hex");
  const stamp = file("android/.setlist-native");
  const previous = !clean && existsSync(stamp) ? readFileSync(stamp, "utf8").split(" ") : [];
  const outputs = ["android/app/build.gradle", "android/app/src/main/AndroidManifest.xml"];
  const signature = () => createHash("sha256").update(read(outputs[0])).update(read(outputs[1])).digest("hex");
  const reuse = previous[0] === structure && outputs.every(path => existsSync(file(path))) &&
    previous[2] === signature();
  if (reuse && previous[1] === content) return;
  run(reuse ? ["--no-clean"] : []);
  writeFileSync(stamp, [structure, content, signature()].join(" "));
}
