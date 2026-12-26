import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const windows = process.platform === "win32";
const gradle = windows ? "cmd.exe" : "./gradlew";
const args = windows ? ["/d", "/c", ".\\gradlew.bat"] : [];
args.push(":app:assembleRelease", "--console=plain");
if (process.argv.includes("--arm64")) args.push("-PreactNativeArchitectures=arm64-v8a");

const workers = process.env.SETLIST_GRADLE_WORKERS ?? (windows ? "2" : undefined);
if (workers !== undefined) {
  if (!/^[1-9][0-9]*$/.test(workers)) throw new Error("SETLIST_GRADLE_WORKERS must be a positive integer");
  args.push(`--max-workers=${workers}`);
}

const result = spawnSync(gradle, args, {
  cwd: fileURLToPath(new URL("../android/", import.meta.url)),
  stdio: "inherit",
});

if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
