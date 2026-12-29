import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

// Only trust a successful push of this exact commit to this repo's main.
// Never select by artifact name alone, by a PR run, or by the latest branch tip.
export async function mainBuild(repository, sha, get) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Invalid checkout SHA");
  const runs = await get("workflows/android-cache.yml/runs?event=push&branch=main&status=success&head_sha=" + sha);
  const run = runs.workflow_runs.find(r =>
    r.event === "push" && r.head_branch === "main" && r.head_sha === sha && r.conclusion === "success" &&
    r.head_repository?.full_name === repository && r.repository?.full_name === repository &&
    Number.isSafeInteger(r.id) && Number.isSafeInteger(r.run_attempt));
  if (!run) return;
  // Only this generation of the main workflow ran both tests and typechecking
  // before uploading. Older artifacts still require checks on the tag runner.
  const name = `android-arm64-tested-${sha}-${run.run_attempt}`;
  const { artifacts } = await get(`runs/${run.id}/artifacts`);
  const artifact = artifacts.find(a =>
    a.name === name && a.expired === false && Number.isSafeInteger(a.id) && /^sha256:[a-f0-9]{64}$/.test(a.digest));
  if (artifact) return { run: run.id, artifact: artifact.id };
}

if (import.meta.main) {
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const repo = process.env.GITHUB_REPOSITORY;
  const get = async path => {
    const response = await fetch(`https://api.github.com/repos/${repo}/actions/${path}`, {
      headers: { Authorization: "Bearer " + process.env.GITHUB_TOKEN },
      redirect: "error", signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error("Could not check the main build");
    return response.json();
  };
  const build = await mainBuild(repo, sha, get).catch(() => undefined);
  if (build) {
    appendFileSync(process.env.GITHUB_OUTPUT, `run=${build.run}\nartifact=${build.artifact}\ntested=1\n`);
    console.log("Using main build", build.run, sha);
  } else console.log("No matching main build available. Building the checked-out tag.");
}
