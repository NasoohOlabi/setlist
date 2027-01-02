# Setlist

An Android gym log built with Expo, React Native and SQLite. Training works offline without an account. Setlist has no hosted database.

## In the gym

- **Train** shows the latest proposed workout until you start one. Use **Review & edit** to adjust it or **Build a workout** to create your own offline. **Edit workout** lets you add, remove, reorder and change exercises during training. Skipping leaves an exercise out of the log. **Quick set** tracks a single exercise separately. Setup changes the exercise, load or assistance, number of sets and rest duration. Tap **Complete set** to record reps. Rest uses elapsed wall time and schedules a local alert between sets. Ending rest or undoing the set cancels it. Undo removes the last set. Finish early records only the sets you logged.
- **Review sets** opens the editor. Save commits the exercise to the log. Unfinished sets persist on this device until saved or undone. The treadmill editor supports partial heart-rate data. Use a note when the details are uncertain.
- **Log** shows workouts by Damascus date. Tap Edit to correct any record. Delete requires confirmation.
- **Settings → Import JSON** merges a Setlist backup by record ID. Existing entries win. A profile is imported only if yours is empty. Export creates a plaintext JSON file with saved workouts and profile. It excludes chat, unfinished sets and credentials. Protect backups and export before uninstalling. A previous backup can restore deleted entries.
- **Timer alerts** use Android notifications with a chime and vibration in Train and Coach, including while the screen is locked. Allow notifications on first use and enable Alarms & reminders from Settings for precise delivery. Android may delay alerts without this access. Silent mode, Do Not Disturb, channel settings and force-stopping the app can suppress alerts. Pause, reset or clear the chat to cancel its countdown alerts. Adjust running rests in 15-second steps or repeat a completed timer.
- **Workout plans** appear in Coach when you ask for a workout. Follow up with a comment like “Make the walk shorter” to revise the latest plan, or tap **Ask Coach to edit** to choose an older one. The updated card moves to the newest reply. Tap the title to expand the list, the cube for a guide or an exercise to open its timer or rep tracker offline. Show coaching notes reveals the cues. A full lifting session defaults to 5–7 distinct exercises. Asking for a focus prioritizes those muscles while keeping the rest of the split. Ask for a short session or a specific number to narrow it. Revisions leave existing trackers alone. Plans stay in chat and never count as completed workouts. The latest or selected plan takes one of the ten chat messages shared with Coach, even in a long conversation.
- **Suggested weights** — Ask “Suggest starting weights” on a plan or during a workout. Coach can use previous sets on the same machine and put suggestions directly on the card. Expand the card to review them. Completed exercises, sets in progress and weights you entered during the workout stay unchanged. If the first response has no usable weight changes, Coach may make one extra request.
- **Timed intervals** let Coach break an exercise into phases. Ask “Plan the speeds for my treadmill run” or tap **Break down** on an existing timed plan item and send the suggested request. Tap the updated exercise and press **Start** once. The tracker highlights the current phase and shows the remaining time for both the interval and the workout item. Timer alerts show the next phase. Change the treadmill settings yourself.
- **Coach cards** appear in replies. Tell Coach the exercise and say "one more set to failure" to tap each rep or enter the total and finish the set. Coach can also offer a multi-set tracker or a rest countdown. Cards work offline once received. Tap to count reps or enter each set's reps. A blank entry uses the prescribed reps if provided. Coach receives the actual set history and timer status with your next message. Progress stays in chat and is shared with Coach in recent messages. Finishing a set does not save a workout.
- **Floating timer** is optional. Enable it in Settings and allow Setlist to display over other apps. Drag the time to move it, tap the time to return, or tap the ring to hide it until you return. After rest or a timed exercise, +mm:ss counts up without starting another set. Allow notifications for an ongoing clock. Android 16 and newer may show a Live Update in the status bar depending on device support and notification settings. Interval changes and timer completion have separate Android notification channels.
- **Exercise demos** include offline Blender clips and interactive 3D views. Chest press has two grip positions. Upper Back uses the horizontal handles and chest support. Search the two-column catalog by equipment name or model.
- **Coach photos and voice** — Tap the image icon to take a photo or choose one from the gallery. You can send a photo alone or add a question. Setlist keeps the cached preview on the phone and aims for a 48 KiB upload copy. A detailed image can still exceed that target. Reading a photo uses an extra GPT-6 Luna request through Kestrel. Coach receives the description, which stays in chat for follow-ups. Check readings before saving. Choose English or Arabic the first time you dictate. Tap the mic to start or stop, hold to switch languages, then edit the text before sending. Android speech recognition may process audio online. Setlist sends only the transcript for voice messages. Tap Play to listen or the chevron to read a long transcript. Photos and supported voice recordings stay in Android’s cache until cleared or evicted.
- **Coach** is optional. Choose Sign in to Kestrel in Settings and finish browser sign-in. Setlist uses PKCE and stores the token in Android SecureStore across restarts. Sign out online in Settings to revoke access and clear the token. A 401 also clears it. On launch Setlist removes the old local OpenAI key without revoking it at OpenAI. Sending a message goes through Kestrel to the OpenAI Responses API with your selected model, store disabled, your profile, saved preferences, active workout progress, up to 10 conversation messages and up to 36 relevant training summaries. A separate history lookup can update long-term notes from your messages. Review or forget those notes in Settings. If lookup fails, Coach uses up to 12 recent training summaries. Network access, model access and API charges apply. The model can suggest a workout for review. Only Save writes it. Chat stays in local SQLite until cleared. SQLite is app-private and is not independently encrypted. Device backups are disabled.

## Timing and weight history

Use **Start set** to measure a set. You can also log completed reps directly and leave duration unknown. After two minutes the active set asks for an optional explanation. Rest deadlines, skips and start times survive restarts. A skipped rest records elapsed time and the target separately. Planned weights start prefilled in the workout and can be adjusted or cleared. A blank weight means unknown, while zero is a recorded value. Log groups entries by day and lets you correct individual recorded loads.

Effect runs the shared clock, workout transitions, durable state commits, transport timeouts and serialized Android alert writes. React renders the current state. SQLite stores only data, so reopening a workout recomputes elapsed time from timestamps.

## Coach delivery

Tap the model under **Coach** or open **Settings → Coach model** to select GPT-6 Luna, GPT-6.1 Terra, or GPT-6.2 Sol (default). The selection is saved on this device. Changing it only affects new messages. Offline messages and retries keep their original selection.

Ask “Show me row machines” to compare three movements offline. Coach replies that mention a model can show up to three exercise pictures. Tap a picture for its animated guide. **Mention in chat** inserts the exercise in your draft for review. **Add to workout** opens an editor for a new exercise in your current workout or latest proposed plan. Saving keeps your existing exercises and progress. Weight starts blank. The button requires room in the plan and no pending messages.

For an instant timer card, send “Rest 90 seconds” or “راحة ٩٠ ثانية” outside a workout. During a lifting session, “How many sets left?” or “كم مجموعة باقي؟” uses the current exercise and completed sets. You can also ask “What’s my next exercise?”, “What’s my rep target?” or “كم الراحة بين المجموعات؟” to read the plan on this phone. Tap **Sets left**, **Rep target** or **Next exercise** above the keyboard during a workout. The answer appears right above the buttons, even while a message is queued. Tap again to hide it. Button answers stay out of chat and future uploads. When offline outside a workout, tap a rest duration for a timer. Timer buttons appear when there are no pending messages. With an earlier message pending, typed prompts join the normal Coach queue. Other messages wait on the phone when Android reports no connection.

Setlist usually chooses relevant training summaries locally. Comparisons, dates and long-term preferences may still need a separate lookup. Photos use a separate description request. Setlist compresses these uploads and requests minimal replies. Only the observations are sent with the subsequent Coach message.

In Coach, tap the model name, select a model and switch on Fast mode for faster replies at higher cost. The setting starts off for each model and is saved on this device. Queued messages retain their original model and speed on retry.

`POST /v1/setlist/coach` accepts a complete gzip request on the current gateway. With streaming support, Coach can show a preview before the full answer arrives. Previews never enter history or change the workout. Subsequent requests use DEFLATE with the previous request as a dictionary. Kestrel may retain the last 32 KiB of a request and its reply in memory for up to five minutes after completion to allow compression and reconnects. A missing dictionary triggers a full gzip upload. Only the public dictionary version is saved by the app for reuse on restart. Session data and drafts stay out of that dictionary.

Regenerate the optional gateway assets from this checkout with `node scripts/coach-tools.mjs ../kestrel/assets/setlist-tools-v2.json ../kestrel/assets/setlist-dictionary.json`. Review the diff, keep the v1 assets intact and test both clients before deploying Kestrel.

Setlist saves each message on the phone first. While Coach is open and signed in, it sends messages in order. Connection failures, timeouts, temporary server errors and interrupted sends retry automatically after 2, 4, 8 and 16 seconds, or longer if requested by the server. Reopening Coach preserves the schedule. If a request for more work or a full session gets fewer than five lifts, Coach may use one extra request to review the plan. A compatible Kestrel gateway can rejoin an identical in-flight request or replay a recent reply. Each attempt can still incur API charges, for example after a restart or a change to the workout. After the last attempt the message stays on the phone and later messages can proceed. Use the pencil to move a failed message back into the composer, or the trash icon to remove a failed, offline or signed-out message.

If a card is invalid, Coach keeps any readable reply and marks the card unavailable. That reply leaves the current workout unchanged.

**Settings → Coach diagnostics** exports or clears the latest 300 delivery events. The JSON includes timestamps, random message IDs, gateway request IDs, status codes, upload sizes before and after compression, decoded reply sizes, times to response headers and previews, elapsed time and validation categories. It excludes message text, workout data, credentials and raw exceptions. Diagnostics stay local until you share them, are separate from workout backups and survive clearing chat.

### Slow-link measurements

An API 35 emulator ran both versions of the app code in the same test shell using Android HTTP/2 over TLS. Local Kestrel servers ran main (`6edd0ce`) and the optional development branch (`24c5bec`). Each direction was limited to 1,000 bytes/s with a 550 ms round trip. A fixed bilingual response and 500 ms per simulated model call isolated transport and request count. Each variant ran three chats with 15 synthetic log entries and an active six-exercise workout. Each chat started with “How many reps today?” followed by “Why is that?” and “Is that for all three sets?”

| Client and gateway | HTTP requests per chat | First turn | Follow-up | Follow-up time |
| --- | ---: | ---: | ---: | ---: |
| 0.2.12 and current protocol | 6 | 7,644 B | 5,121 B | 7.23 s |
| 0.2.13 and current protocol | 3 | 3,799 B | 1,241 B | 2.32 s |
| 0.2.13 and optional streaming protocol | 3 | 3,925 B | 528 B | 1.42 s |

Figures are rounded medians of three first turns and six follow-ups per variant, from send attempt to saved reply. Byte counts include encrypted TCP payloads in both directions, HTTP framing and the first TLS handshake. They exclude DNS, IP/TCP headers, radio traffic and retransmissions. The optional protocol showed a first preview at 0.96 s on follow-ups. Killing and reopening the app between turns raised its median follow-up to 3,330 B and 4.48 s in two more chats. Actual inference time and reception vary. A second run at 500 bytes/s in each direction and 1.2 s round trip gave median follow-up times of 13.61 s, 4.22 s and 2.40 s respectively across two chats per variant. The offline network suite below checks request sizes and recovery independently of model speed.

## Read one day of Coach chat over ADB

Use this only when the owner wants to share the transcript. With Node 24 and Android platform tools on a trusted computer, authorize ADB, run `adb devices`, and keep the signed Setlist app open and unlocked. Replace SERIAL with the exact device identifier. No root, debug build or screen scraping is needed.

```sh
node scripts/coach-chat.mjs SERIAL today
node scripts/coach-chat.mjs SERIAL 2026-12-31
```

Check the date on the phone and tap **Allow once** within 60 seconds. Cancel unexpected prompts. Each request needs fresh approval. An authorized ADB host can simulate taps, and the prompt cannot identify the requesting computer. Only authorize trusted computers and disable debugging afterwards. Append `--dev` after the day for Setlist Dev.

The command writes one UTF-8 JSON object to stdout. Failure or cancellation returns a nonzero exit code without a transcript. `day` uses the phone's current time zone, including for past dates. `messages` are ordered by Unix milliseconds (`at`), preserving stored order for ties. They include role, text, media flags, plan and tracker summaries, and pending delivery state when present. Cleared chats, undated entries and unsaved previews cannot be recovered. The separate `events` array contains that day's entries from the last 300 delivery events, including error categories and HTTP status. Events can outlive a cleared chat. Completed messages do not retain delivery IDs. Raw tool calls are not stored.

The Android provider requires the DUMP permission and shell UID. It streams the approved result through a pipe without creating an export file or uploading data. It excludes sign-in storage, raw errors, media, profile, memories and journal. Common pasted token formats are masked, but free text can still contain secrets. Keep stdout private and out of shared logs and commits. The existing **Export diagnostics** action stays message-free.

For emulator-only verification run `npm run test:e2e -- -Suite export`. This resets Setlist Dev on the disposable AVD, seeds synthetic messages as root, then switches ADB to the ordinary shell for retrieval.

## One UI components

Import controls and styles from `./ui`. The app uses the Android system font and scales it with the user's text setting. Use `PageTitle` for a scrolling tab title, `Group` for related content, `Button row` for a navigation choice and `Segments` for mutually exclusive options. Use `Field` for labeled forms or `Input` for a custom numeric control. Keep the dark live surface for active exercises and timers.

Use `PageModal` for full screens and `Sheet` for short decisions. Android handles alerts, permissions, keyboards and pickers. Give icon actions a spoken label and expose selection, checked and expanded state. Exercise demos respect reduced motion and can be played manually.

The shared palette, type sizes, spacing, radii and minimum touch target live in `ui/tokens.json`. Expo prebuild also generates the native alert and floating timer styles from those tokens. Run `npm test` to check imports, contrast, Android cache invalidation and screen behavior. Check compact screens at larger font scales, including the keyboard, navigation bar and paused demos, on the disposable AVD.

## Build

Use Node 24, JDK 17, Android SDK 37 with Build Tools 36 and 37, NDK 27.1.12297006 and CMake 3.22.1. Set JAVA_HOME and ANDROID_HOME.

```powershell
npm ci
npm test
npm run typecheck
npm run build:android -- --arm64
```

Windows builds default to two Gradle workers. Set SETLIST_GRADLE_WORKERS to a positive integer to tune npm run build:android on any platform. Other platforms keep Gradle defaults when unset.

Setlist Dev builds use production JavaScript and Hermes and skip the R8 shrinker for faster iteration. This makes the local APK larger. Add `--minify` to exercise release shrinking locally. Stable builds (`SETLIST_RELEASE=1`) always run R8.

Repeat builds reuse the generated Android project, Gradle task graph and Metro transforms. Native configuration or package ID changes regenerate the project. Pass `--clean` to regenerate explicitly. Keep native customizations in Expo plugins, outside the generated directory.

The sideload APK is at `android/app/build/outputs/apk/release/app-release.apk`. Expo uses a debug signing key for this local build. Preserve the signing key for in-place upgrades. Omit --arm64 to include default emulator architectures. The generated Android project, local imports and builds are excluded from Git. Never bundle personal history or API keys.

Register setlist with app.setlist:/oauth2redirect and setlist-dev with app.setlist.dev:/oauth2redirect in Kestrel CLIENTS. Rebuild Android after changing schemes.

Kestrel authentication, its tests and build helpers in scripts are adapted from Saddlebag under its MIT license (see THIRD_PARTY_LICENSE).

## Android emulator tests

On Windows, install the build dependencies above, Python 3.10+, and Android SDK command-line tools. With `ANDROID_HOME` set, install the test dependencies once from the project root.

```powershell
python -m pip install -r scripts/requirements-e2e.txt
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat" "platform-tools" "emulator" "system-images;android-35;default;x86_64"
```

The runner builds before starting a new emulator. It defaults to two Gradle workers. Use `-MaxWorkers 1` to reduce concurrency further.

Run `npm run test:e2e` to build the x86_64 test APK and run all 32 offline cases. The default emulator build keeps the release JS bundle and Hermes but skips the native shrinker. Pass `-Minify` to include R8. Phone releases always retain R8. The runner creates or reuses **Setlist_API35** on port 5576. **Each case clears Setlist Dev data on this AVD.** Reserve it for disposable test data. UI Automator drives the app. The tests use root access on the default AOSP image to seed selected workouts and inspect SQLite.

```powershell
npm run test:e2e -- -Suite workout
npm run test:e2e -- -Case JournalTests -SkipBuild
npm run test:e2e -- -Suite coach -SkipBuild
npm run test:e2e -- -Suite network -Repeat 2 -SkipBuild
npm run test:e2e -- -Case build_stop_review -SkipBuild
```

`-Case` matches part of a test name. Use `-SkipBuild` to reuse `setlist-e2e.apk` when the app and test entry point are unchanged. Failed cases save their own screenshot and UI hierarchy under `.private/android-failure/`. The runner shuts down an emulator it started unless you pass `-KeepEmulator`. To stop it later, run `& "$env:ANDROID_HOME\platform-tools\adb.exe" -s emulator-5576 emu kill`.

| Group | Cases | Journeys |
| --- | ---: | --- |
| Workout | 13 | Build and reorder plans, skip or swap exercises, extend rest, finish early, complete a timed exercise, review and edit saved sets, undo a Quick set, compare 3D models and recover queued messages |
| Journal (included in workout) | 3 | Correct invalid treadmill zones, preserve zero assistance and cancel a change, confirm deletion of a note |
| Coach | 9 | Compare rows and add an exercise, recover interrupted delivery, inspect the compressed request, keep direct lifts and handle unavailable plans, start a plan by machine number, forget a preference, clear diagnostics, keep an active workout through a new chat and correct a card's rep count |
| Network | 7 | Bound history uploads after a failed lookup, stream split replies, retry a dropped connection, prepare two JPEG uploads, answer offline workout questions, interrupt a preview with airplane mode and resume the queue |

The emulator Gradle init script selects a separate test entry point. It simulates a signed-in session and exchanges request and response files in private app storage. The network suite also uses Android HTTP through ADB reverse to a loopback-only server with synthetic credentials. Only the test APK permits cleartext loopback traffic. The default tests never contact OpenAI and do not verify OAuth, production networking, or live model output. Build a fresh APK with the normal build command before distribution.

For one billable Sol request, supply a dedicated Kestrel test session token through the host environment variable `SETLIST_E2E_TOKEN` and select `-Suite live`. The host forwards the emulator's gzipped request to production Kestrel and returns the response to the app. This tests live generation with synthetic data. Android sign-in and the device HTTP transport remain outside this check. The default `all` suite excludes live calls.

### Local agent runs

Start LM Studio's server and load a local chat model with structured output support. The runner connects directly to `127.0.0.1:8081` and uses the first loaded LLM. Set `SETLIST_LM_PORT` or `SETLIST_LM_MODEL` to select a different local port or loaded instance. No cloud API key is needed. The agent suite cannot fall back to Kestrel or follow redirects.

```powershell
npm run test:agent -- -Repeat 3
npm run test:agent -- -SkipBuild -Case generated_workout
```

The six agent cases run separately from the deterministic suite. In five of them the local model chooses one visible, allowed control at a time to time a Quick set, pick a Coach model, save two prescribed sets, adjust a paused timer or remove a signed-out message. The runner checks each choice, limits each task to seven taps, and verifies the outcome independently. The sixth case sends synthetic Coach context from the emulator to LM Studio for a structured plan. The runner converts the local result to the Coach response format and verifies the date, exercises, start and restart. Model mistakes fail the case.

### Benchmarks

```powershell
npm run benchmark -- -SkipBuild
npm run benchmark -- -Suite workout -Case quick_set -Repeat 5 -SkipBuild
npm run benchmark:compare -- $baselineDirectory $candidateDirectory
python -B scripts/test_android_bench.py
```

Set the two directory variables to the paths printed by the runs you want to compare. The Python command checks the benchmark math and agent safeguards without starting an emulator.

Agent and repeated runs automatically enable measurement. Each case updates the following files in `.private/benchmarks/<UTC timestamp>-<suite>/`.

- `journeys.csv` has one row per attempt with the result, startup, CPU, peak memory, jank, I/O, network rates and local inference costs in time and tokens. Blank cells indicate missing or inapplicable readings.
- `report.json` keeps the raw readings, pass status, agent taps, device and APK details, and collection warnings.
- `summary.csv` groups readings by test and metric, showing count, minimum, mean, median, nearest-rank p95 and maximum. Selected actions also have `journey.*_ms` measurements from dispatching the tap through observing the expected UI state. These include ADB and UI Automator latency.

The comparison writes `comparison.csv` in the candidate directory for matching metrics, leaving percentage changes blank when the baseline is zero. Compare like-for-like runs on the same host, image, model and load. Check failures and sample counts before interpreting deltas.

| Scope | Measurements |
| --- | --- |
| Setlist | Launch and first usable Train screen, CPU time, memory, threads, page faults, I/O, views, frame percentiles, missed deadlines and jank |
| Automation | UI hierarchy size and retrieval, selector waits, ADB taps and database round trips |
| Emulator and host | Available memory, traffic, packet drops and errors, host CPU, swap, disk throughput and system counters |
| LM Studio and QEMU | Process group CPU, resident memory and I/O |
| NVIDIA GPU, when available | Utilization, memory activity, VRAM, clocks, temperature and power |
| Coach and local inference | Compression, payload sizes, latency, token usage, time to first token and generation speed |

Cases include setup, deliberate waits and instrumentation. Gauges are sampled at one-second intervals plus collection time. Android process totals and frame statistics are captured before deliberate restarts and at case end. `case.` values summarize one case. Process CPU percentages use one logical core as 100%. LM Studio time-to-first-token and generation times are in seconds. Bandwidth is measured in bytes per second over the case. Host and emulator traffic include other activity. Local request and response sizes count JSON bodies only. GPU memory activity is a utilization percentage. The harness does not measure physical RAM bandwidth or attribute total machine traffic or power to Setlist.

## Android releases

Download [Setlist-arm64.apk and its SHA-256 checksum](https://github.com/NasoohOlabi/setlist/releases/latest). Verify with `sha256sum -c Setlist-arm64.apk.sha256`. Stable uses `com.nasooholabi.setlist.stable` and installs alongside Setlist Dev. Each installation has separate storage. Use JSON export and import for saved workouts and profile.

When the version or native inputs change on main, Actions tests, typechecks and builds ARM64 once without the release key. The tested build remains available to the matching tag for one day. The tag job checks the exact main push, commit, run, artifact and digest. It reuses that result without installing npm dependencies again. On a miss it installs dependencies, tests, typechecks and builds from source. Both paths check Android and Expo versions, reject emulator builds, sign and verify the certificate. Only install the APK from the published release.

To release, update the version in app.json and package.json, update the lockfile, then push a matching vX.Y.Z tag. Each component ranges from 0 to 999. Android version codes use X × 1,000,000 + Y × 1,000 + Z. GitHub Actions tests, builds, signs and verifies the APK before publishing. To retry an unpublished tag, dispatch android.yml with that tag.

Maintain the original PKCS12 key (alias setlist) and password in a private backup. Set repository secrets ANDROID_KEYSTORE_BASE64 and ANDROID_KEYSTORE_PASSWORD. The workflow pins the certificate fingerprint to preserve update compatibility.

## Exercise guides and load changes

Open **Train → Technogym 3D catalog** to browse the [Selection brochure](https://www.innovativefit.com/pdfs/900/Brochure%20-%20Technogym%20Selection.pdf#page=5) by name or model number. The catalog includes eight plate-loaded Pure Strength demonstrations alongside the Selection models. These are illustrative rigs and each multi-use station shows one example.

Open **Train → Build a workout → Power House workouts** for nine editable sessions. The rotation uses 28 confirmed and 17 uncertain machines. Total Abdominal and Rotary Torso stay visible for identification only. Use **Swap exercise** before a set or **Swap remaining sets** between sets. Choose a replacement or split two or more remaining sets between two machines. The first gets the extra set when the count is odd. Completed sets stay with their original exercise. Set a new load on each replacement.

Open **3D guide** during a workout. The offline Blender video loops automatically. Pause it or choose **Half speed** to study a rep. On Chest Press, select **Horizontal** or **Vertical** to see the athlete use the highlighted pair. Choose **Interactive 3D** to rotate the model or hide the figure. **Back to video** returns to the selected demonstration. **Start set** controls your own timer independently. Only the brochure and external YouTube links need an internet connection.

See [Rendering exercise videos](scripts/blender/README.md) to regenerate the clips or open an editable scene.

Use **Swap exercise** before starting the first set, in the workout editor or in Quick set setup. For a flat bench press, the first suggestion is Chest Press (M970). Select **Other machines** to browse the alternatives. Check availability before choosing **Use Chest Press**. Swapping keeps sets, reps and rest, clears the previous load and exercise notes, and leaves the gym inventory unchanged.

Run `node scripts/build-machines.mjs` from the project root to regenerate the standalone `machines.html` viewer after changing the shared scenes or catalog. The first build fetches esbuild through npm. Open the generated file directly in a WebGL browser.

Tap the kg field or adjust it in 2.5 kg steps. During rest you can also adjust by 5 kg. Use **Drop set** to enter reps already completed and the new load. Count only the additional reps after each change. **Complete set** records all portions with one duration. Changing the weight during rest affects the next set.
