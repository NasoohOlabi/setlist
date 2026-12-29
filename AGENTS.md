# Setlist

Preserve uncommitted changes. Ask before running `git worktree add` inside an active user checkout. Harness-managed worktrees are fine. When recovering work, read the original T3 prompts and follow the user's latest intent.

## Parallel development

Use a separate branch per change. For parallel threads, use isolated worktrees based on current `origin/main`. Each thread owns its PR to `main`. No coordinating thread is required.

- Build and test app changes on Android. Check for regressions and visually inspect changed screens and animations. For instructions or documentation alone, review the diff and validate the documented commands or workflow.
- Use disposable emulators. The default E2E runner clears Setlist Dev data on Setlist_API35 (port 5576). Run one suite at a time on that AVD, or use distinct AVDs and ports with explicit device targets. Never run destructive tests on the physical phone.
- Open the PR, use T3 PR watch while checks or required reviews are pending, resolve conflicts and feedback, and retest affected behavior after integration changes. Merge when requirements are met and verify the merge on `origin/main`.
- Report tests and the merged commit. Ordinary work ends here. Leave version bumps, release tags, publication and physical phone installs to an explicit release request. If another applicable instruction requires delivery before settlement, leave the thread open until a shared release containing its merge is verified or the user waives that requirement.

## Release on request

When the user asks to release Setlist, deliver all changes included in the selected merged `main` commit. Open feature branches can continue independently.

1. Check for an active release PR, tag build or installation. Coordinate with that release before starting another. Use one release PR at a time and recheck the latest version and tags before merging.
2. Follow the Android releases section in README.md. Bump the version in `app.json`, `package.json` and `package-lock.json` together. Build and test the combined app on Android, verify changed screens and animations, and follow the PR process above.
3. Fetch `origin/main` and verify the release PR's merged commit and version. Push the matching `vX.Y.Z` tag on that exact commit, even if main has advanced. Never move an existing tag. Monitor the Android release workflow. For an unpublished matching tag, retry `android.yml` with that tag.
4. Verify the published tag, APK signing certificate and SHA-256 checksum. Install the published `Setlist-arm64.apk` with `adb -s <phone-serial> install -r Setlist-arm64.apk`. Verify the installed version of `com.nasooholabi.setlist.stable` on that phone. User confirmation of installing that exact release over the internet also counts.
5. Report the commit, tag, release link and verification results. Keep the release thread unsettled until delivery is verified or the user explicitly waives the remaining steps. If blocked, explicitly unsettle it, continue available work and ask for the missing action or waiver. Respect manual settlement by the user.
