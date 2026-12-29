import { spawnSync } from "node:child_process";
import { prebuildAndroid } from "./android-prebuild.mjs";
import { fileURLToPath } from "node:url";

const windows = process.platform === "win32";
const e2e = process.argv.includes("--e2e");
const root = new URL("../", import.meta.url);
// Expo skips React Native's unconditional Metro cache reset in CI mode.
// The template ships with Expo, so prebuild needn't contact the registry.
const env = { ...process.env, CI: "1", NODE_ENV: "production", EXPO_OFFLINE: "1" };
// A clean in another project can clear the global Metro cache on Windows.
env.EXPO_METRO_CACHE_OUTPUT_DIR ??= fileURLToPath(new URL(".expo/metro-cache/", root));
if (e2e) env.SETLIST_RELEASE = "0";
const gradle = windows ? "cmd.exe" : "./gradlew";
const args = windows ? ["/d", "/c", ".\\gradlew.bat"] : [];
if (e2e) {
  args.push("-I", "../scripts/android-e2e.gradle", "-PreactNativeArchitectures=x86_64");
} else if (process.argv.includes("--arm64")) args.push("-PreactNativeArchitectures=arm64-v8a");
// Keep production JS and Hermes for local builds. R8 can take longer than
// the rest of the build combined. Stable and --minify always run it.
if (env.SETLIST_RELEASE !== "1" && !process.argv.includes("--minify"))
  args.push("-Pandroid.enableMinifyInReleaseBuilds=false", "-Pandroid.enableShrinkResourcesInReleaseBuilds=false");
args.push(":app:assembleRelease", "--console=plain", "--build-cache");
// CI starts with an empty project directory. Reuse the task graph locally.
if (!process.env.CI) args.push("--configuration-cache");

const workers = process.env.SETLIST_GRADLE_WORKERS ?? (windows ? "2" : undefined);
if (workers !== undefined) {
  if (!/^[1-9][0-9]*$/.test(workers)) throw new Error("SETLIST_GRADLE_WORKERS must be a positive integer");
  args.push(`--max-workers=${workers}`);
}

function run(command, argv, cwd) {
  const result = spawnSync(command, argv, { cwd, env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

prebuildAndroid(root, { release: env.SETLIST_RELEASE === "1", clean: process.argv.includes("--clean") },
  flags => run(process.execPath, [
    "node_modules/expo/bin/cli", "prebuild", "--platform", "android", "--no-install", ...flags,
  ], fileURLToPath(root)));
run(gradle, args, fileURLToPath(new URL("android/", root)));
