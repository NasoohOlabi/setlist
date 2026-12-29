# Setlist

Preserve uncommitted changes. Ask before running `git worktree add` inside an active user checkout. Harness-managed worktrees are fine. When recovering work, read the original T3 prompts and follow the user's latest intent.

## Finish every thread

Unless the user explicitly waives a step, complete and report each outcome before settling.

1. Build and test on Android. Check for regressions and visually inspect changed screens and animations.
2. Open a PR to `main`. Use T3 PR watch while checks or reviews are pending. Fix failures, address feedback, meet merge requirements, merge and verify the commit.
3. Publish a signed Android release from merged `main`. Verify the tag, APK signature and checksum.
4. Install that release on the user's physical phone via ADB and verify its version, or get the user's confirmation that they installed that version over the internet. A link or emulator run alone is insufficient.

Keep the thread unsettled after merge until delivery is verified. If blocked, explicitly unsettle it, continue any available work and ask for the missing action or an explicit waiver. Respect manual settlement by the user.
