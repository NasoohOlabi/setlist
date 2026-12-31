import { spawnSync } from "node:child_process";

const [serial, day = "today", variant, ...extra] = process.argv.slice(2);
if (!serial || serial.startsWith("-") || extra.length ||
    (variant !== undefined && variant !== "--dev") ||
    (day !== "today" && !/^\d{4}-\d{2}-\d{2}$/.test(day))) {
  console.error("Usage: node scripts/coach-chat.mjs SERIAL [today|YYYY-MM-DD] [--dev]");
  process.exit(2);
}

const app = "com.nasooholabi.setlist" + (variant ? "" : ".stable");
console.error("Keep Setlist open and approve the requested day on the phone.");
const result = spawnSync("adb", ["-s", serial, "shell", "-T", "content", "read",
  "--uri", "content://" + app + ".coach/" + day],
  { timeout: 75000, maxBuffer: 64 * 1024 * 1024, encoding: "utf8" });
try {
  if (result.status !== 0) throw Error();
  const data = JSON.parse(result.stdout);
  if (data.version !== 1 || !Array.isArray(data.messages) || !Array.isArray(data.events) ||
      (day !== "today" && data.day !== day)) throw Error();
  process.stdout.write(JSON.stringify(data) + "\n");
} catch {
  console.error("No export. Check adb devices, installed build, foreground app, date and approval.");
  process.exitCode = 1;
}
