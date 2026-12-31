import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { androidCacheKey, prebuildAndroid } from "./android-prebuild.mjs";
import { mainBuild } from "./android-artifact.mjs";

test("release reuse requires a successful main push and its exact, tested, unexpired artifact", async () => {
  const repository = "user/setlist", sha = "a".repeat(40);
  const repo = { full_name: repository };
  const build = { id: 45, run_attempt: 2, event: "push", head_branch: "main", head_sha: sha,
    conclusion: "success", head_repository: repo, repository: repo };
  const artifact = { id: 84, name: "android-arm64-tested-" + sha + "-2", expired: false, digest: "sha256:" + "b".repeat(64) };
  const find = (run = {}, apk = {}) => mainBuild(repository, sha, async path => {
    if (path === "runs/45/artifacts") return { artifacts: [{ ...artifact, ...apk }] };
    assert.equal(path, "workflows/android-cache.yml/runs?event=push&branch=main&status=success&head_sha=" + sha);
    return { workflow_runs: [{ ...build, ...run }] };
  });
  assert.deepEqual(await find(), { run: 45, artifact: 84 });
  // An older preparation built the APK without checking TypeScript or running tests.
  assert.equal(await find({}, { name: "android-arm64-" + sha + "-2" }), undefined);
  for (const invalid of [{ event: "pull_request" }, { head_branch: "other" }, { head_sha: "b".repeat(40) },
    { conclusion: "failure" }, { head_repository: { full_name: "fork/setlist" } }, { repository: null },
    { run_attempt: 3 }]) assert.equal(await find(invalid), undefined);
  for (const invalid of [{ expired: true }, { digest: null }, { name: "other" }, { id: "another" }])
    assert.equal(await find({}, invalid), undefined);
  assert.equal(await mainBuild(repository, sha, async () => ({ workflow_runs: [] })), undefined);
});

test("incremental Android builds reuse only compatible native projects", t => {
  const dir = mkdtempSync(join(tmpdir(), "setlist-build-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = pathToFileURL(dir + "/");
  const write = (name, value) => writeFileSync(new URL(name, root), value);
  mkdirSync(new URL("scripts/", root));
  mkdirSync(new URL("ui/", root));
  mkdirSync(new URL("android/app/src/main/", root), { recursive: true });
  const configure = (version, dependency = "1") => {
    write("app.json", JSON.stringify({ expo: { version } }));
    write("package-lock.json", JSON.stringify({ version, packages: { "": { version }, expo: { version: dependency } } }));
  };
  configure("0.1.0");
  for (const path of ["app.config.js", "ui/tokens.json", "scripts/with-timer.cjs", "scripts/TimerService.kt", "icon.png", "end.wav",
    "scripts/CoachProvider.kt", "scripts/android-prebuild.mjs", "scripts/build-android.mjs", "metro.config.cjs"])
    write(path, "initial");

  const build = (release = false, clean = false) => {
    const calls = [];
    prebuildAndroid(root, { release, clean }, flags => {
      calls.push(flags);
      write("android/app/build.gradle", String(release));
      write("android/app/src/main/AndroidManifest.xml", String(release));
    });
    return calls;
  };
  assert.deepEqual(build(), [[]]);
  const initialKey = androidCacheKey(root);
  assert.match(initialKey, /^android-arm64-jdk17-v2-[a-f0-9]{64}$/);
  write("App.tsx", "new JS");
  assert.deepEqual(build(), []);
  configure("0.1.1");
  assert.deepEqual(build(), [["--no-clean"]]);
  assert.equal(androidCacheKey(root), initialKey);
  write("scripts/TimerService.kt", "new service");
  assert.deepEqual(build(), [["--no-clean"]]);
  const serviceKey = androidCacheKey(root);
  assert.notEqual(serviceKey, initialKey);
  write("scripts/CoachProvider.kt", "new provider");
  assert.deepEqual(build(), [["--no-clean"]]);
  assert.notEqual(androidCacheKey(root), serviceKey);
  assert.deepEqual(build(true), [[]]);
  assert.deepEqual(build(true), []);
  assert.deepEqual(build(), [[]]);
  write("android/app/src/main/AndroidManifest.xml", "foreign scheme");
  assert.deepEqual(build(), [[]]);
  configure("0.1.1", "2");
  assert.notEqual(androidCacheKey(root), serviceKey);
  assert.deepEqual(build(), [[]]);
  for (const path of ["scripts/with-timer.cjs", "ui/tokens.json", "app.config.js", "end.wav", "icon.png"]) {
    const key = androidCacheKey(root);
    write(path, "changed");
    assert.notEqual(androidCacheKey(root), key, path);
    assert.deepEqual(build(), [[]], path);
  }
  assert.deepEqual(build(false, true), [[]]);
});
