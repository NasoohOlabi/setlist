# Setlist

An Android gym log built with Expo, React Native and SQLite. Training works offline without an account. Setlist has no hosted database.

## In the gym

- **Train** starts on assisted pull-ups. Setup changes the exercise, load or assistance, number of sets and rest duration. Adjust the reps after each set, then tap **Log set**. Rest uses elapsed wall time and schedules a local alert between sets. Ending rest or undoing the set cancels it. Undo removes the last set. Finish early records only the sets you logged.
- **Review sets** opens the editor. Save commits the exercise to the log. Unfinished sets persist on this device until saved or undone. The treadmill editor supports partial heart-rate data. Use a note when the details are uncertain.
- **Log** shows workouts by Damascus date. Tap Edit to correct any record. Delete requires confirmation.
- **Settings → Import JSON** merges a Setlist backup by record ID. Existing entries win. A profile is imported only if yours is empty. Export creates a plaintext JSON file with saved workouts and profile. It excludes chat, unfinished sets and credentials. Protect backups and export before uninstalling. A previous backup can restore deleted entries.
- **Timer alerts** use Android notifications with a chime and vibration in Train and Coach, including while the screen is locked. Allow notifications on first use and enable Alarms & reminders from Settings for precise delivery. Android may delay alerts without this access. Silent mode, Do Not Disturb, channel settings and force-stopping the app can suppress alerts. Pause, reset or clear the chat to cancel its countdown alerts. Adjust running rests in 15-second steps or repeat a completed timer.
- **Workout plans** appear in Coach when you ask for a workout. Follow up with a comment like “Make the walk shorter” to revise the latest plan, or tap **Edit plan** to choose an older one. The updated card moves to the newest reply. Tap an exercise to open its timer or rep tracker offline. Revisions leave existing trackers alone. Plans stay in chat and never count as completed workouts. The latest or selected plan takes one of the ten chat messages shared with Coach, even in a long conversation.
- **Timed intervals** let Coach break an exercise into phases. Ask “Plan the speeds for my treadmill run” or tap **Break down** on an existing timed plan item and send the suggested request. Tap the updated exercise and press **Start** once. The tracker highlights the current phase and shows the remaining time for both the interval and the workout item. Timer alerts show the next phase. Change the treadmill settings yourself.
- **Coach cards** appear in replies. Tell Coach the exercise and say "one more set to failure" to tap each rep or enter the total and finish the set. Coach can also offer a multi-set tracker or a rest countdown. Cards work offline once received. Tap to count reps or enter each set's reps. A blank entry uses the prescribed reps if provided. Coach receives the actual set history and timer status with your next message. Progress stays in chat and is shared with Coach in recent messages. Finishing a set does not save a workout.
- **Coach** is optional. Choose Sign in to Kestrel in Settings and finish browser sign-in. Setlist uses PKCE and stores the token in Android SecureStore across restarts. Sign out online in Settings to revoke access and clear the token. A 401 also clears it. On launch Setlist removes the old local OpenAI key without revoking it at OpenAI. Sending a message goes through Kestrel to the OpenAI Responses API with gpt-5.4-mini, store disabled, the profile, up to 15 recent records and 10 conversation messages. Network access, model access and API charges apply. The model can suggest a workout for review. Only Save writes it. Chat stays in local SQLite until cleared. SQLite is app-private and is not independently encrypted. Device backups are disabled.

## Timing and weight history

Use **Start set** to measure a set. You can also log completed reps directly and leave duration unknown. After two minutes the active set asks for an optional explanation. Rest deadlines, skips and start times survive restarts. A skipped rest records elapsed time and the target separately. Enter a weight or tap **Use suggested** to confirm it. A blank weight means unknown, while zero is a recorded value. Log groups entries by day and lets you correct individual recorded loads.

Effect runs the shared clock, workout transitions, durable state commits, scheduled retries, transport timeouts and serialized Android alert writes. React renders the current state. SQLite stores only data, so reopening a workout recomputes elapsed time from timestamps.

## Build

Use Node 24, JDK 17, Android SDK 37 with Build Tools 36 and 37, NDK 27.1.12297006 and CMake 3.22.1. Set JAVA_HOME and ANDROID_HOME.

```powershell
npm ci
npm test
npm run typecheck
npm run build:android -- --arm64
```

The sideload APK is at `android/app/build/outputs/apk/release/app-release.apk`. Expo uses a debug signing key for this local build. Preserve the signing key for in-place upgrades. Omit --arm64 to include default emulator architectures. The generated Android project, local imports and builds are excluded from Git. Never bundle personal history or API keys.

Register setlist with app.setlist:/oauth2redirect and setlist-dev with app.setlist.dev:/oauth2redirect in Kestrel CLIENTS. Rebuild Android after changing schemes.

Kestrel authentication, its tests and build helpers in scripts are adapted from Saddlebag under its MIT license (see THIRD_PARTY_LICENSE).

## Android emulator tests

On Windows, install Python 3.10+ with `python -m pip install uiautomator2==3.15.2`, Android SDK command-line tools, platform tools, the emulator and the `system-images;android-35;default;x86_64` AOSP image. Set `ANDROID_HOME` and put `adb` on PATH. With the build dependencies above, run:

```powershell
powershell -NoProfile -File scripts/android-emulator.ps1
```

The runner creates or reuses the dedicated **Setlist_API35** emulator on port 5576, builds the x86_64 development APK and resets Setlist Dev data on that emulator. Reserve this AVD for disposable test data. The tests use UI Automator and the AOSP image's root access to seed a workout and inspect SQLite. No Coach account is needed. Use `-SkipBuild` to repeat the tests against the last local APK. Stop the emulator with `adb -s emulator-5576 emu kill`.

## Android releases

Download [Setlist-arm64.apk and its SHA-256 checksum](https://github.com/NasoohOlabi/setlist/releases/latest). Verify with `sha256sum -c Setlist-arm64.apk.sha256`. Stable uses `com.nasooholabi.setlist.stable` and installs alongside Setlist Dev. Each installation has separate storage. Use JSON export and import for saved workouts and profile.

To release, update the version in app.json and package.json, update the lockfile, then push a matching vX.Y.Z tag. Each component ranges from 0 to 999. Android version codes use X × 1,000,000 + Y × 1,000 + Z. GitHub Actions tests, builds, signs and verifies the APK before publishing. To retry an unpublished tag, dispatch android.yml with that tag.

Maintain the original PKCS12 key (alias setlist) and password in a private backup. Set repository secrets ANDROID_KEYSTORE_BASE64 and ANDROID_KEYSTORE_PASSWORD. The workflow pins the certificate fingerprint to preserve update compatibility.

## Exercise guides and load changes

Open **How to** on a workout, Coach exercise or tracker. **All guides** also works offline. Four lower-body guides use original diagrams for pin-selected machines. The remaining guides use start and finish photos from the [Free Exercise DB](https://github.com/yuhonas/free-exercise-db) under its [public domain dedication](assets/exercises/LICENSE). These are examples of the movement. The assisted pull-up uses the unassisted movement photos. Videos open on YouTube. The 14 Technogym video guides fetch thumbnails from YouTube when opened. Opening a cable guide also requests a [Technogym station photo from GymVault](https://www.gymvault.co/equipment/technogym-dual-adjustable-pulley) and offers a link to the manufacturer. The gym uses the Technogym Selection M990 seated leg curl and M991 leg extension shown in the [Selection catalog, page 14](https://www.innovativefit.com/pdfs/900/Brochure%20-%20Technogym%20Selection.pdf#page=14).

All live workouts use **Focus**. The 16 interactive demonstrations cover the horizontal leg press, M990, M991, 11 cable station exercises, seated cable row and lat pulldown. Other guides show start and finish images. Unmatched exercises still provide controls and a guide picker. Drag horizontally to rotate the model, pause the demonstration or hide the figure. Use Start set to time your real set. The demonstration does not count reps or change the timer. The Expo config plugin preserves the Android GL view constructor in optimized builds.

Tap the kg field or adjust it in 2.5 kg steps. During rest you can also adjust by 5 kg. Use **Drop set** to enter reps already completed and the new load. Count only the additional reps after each change. **Complete set** records all portions with one duration. Changing the weight during rest affects the next set.
