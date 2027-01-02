"""Run against the disposable Setlist_API35 AVD. Resets Setlist Dev only."""
import argparse
import gzip
import http.client
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
import time
import unittest
import xml.etree.ElementTree as ET
from datetime import date, timedelta
from pathlib import Path

import uiautomator2 as u2

SERIAL = "emulator-5576"
APP = "com.nasooholabi.setlist"
ROOT = Path(__file__).resolve().parents[1]
APK = ROOT / "android/app/build/outputs/apk/release/setlist-e2e.apk"
bench = None
first_tap = False


def adb(*args, timeout=30):
    for attempt in range(3):
        result = subprocess.run(
            ["adb", "-s", SERIAL, *args], timeout=timeout, capture_output=True, encoding="utf-8"
        )
        if not result.returncode:
            return result.stdout.strip()
        # Under host load adb can fail to open the local daemon socket. Only
        # retry a command that never reached the device. Never repeat a tap
        # or a SQLite write on an ambiguous transport or device error.
        if attempt == 2 or "cannot connect to daemon" not in result.stderr:
            raise RuntimeError(f"adb {args[0]} failed: {result.stderr or result.stdout}")
        time.sleep(.5 * (attempt + 1))


def shell(*args):
    return adb("shell", shlex.join(map(str, args)))


def screen():
    start = time.monotonic()
    xml = device.dump_hierarchy()
    nodes = list(ET.fromstring(xml).iter("node"))
    if bench:
        bench.add("automation.hierarchy_ms", (time.monotonic() - start) * 1000)
        bench.add("automation.hierarchy_bytes", len(xml.encode()))
        bench.add("automation.node_count", len(nodes))
    return nodes


def find(label):
    start = time.monotonic()
    deadline = start + 14
    while time.monotonic() < deadline:
        nodes = screen()
        labels = []
        for node in nodes:
            if node.get("package") != APP:
                continue
            for key in ("content-desc", "text"):
                value = node.get(key)
                if value:
                    labels.append(value)
                    if value == label and (label not in ("Weight (kg)", "What made this set take longer? (optional)") or key == "content-desc"):
                        if bench:
                            bench.add("automation.find_ms", (time.monotonic() - start) * 1000)
                        return node
        time.sleep(0.15)
    raise AssertionError(f"Missing {label!r}. Visible: {labels}")


def tap(label, *, expect=None):
    global first_tap
    node = find(label)
    if first_tap:
        # Safe-area insets arrive after the initial render. A stale first
        # coordinate can miss Save or even hit Android's Home button.
        for _ in range(4):
            time.sleep(.12)
            current = find(label)
            if current.get("bounds") == node.get("bounds"):
                break
            node = current
        else:
            raise AssertionError(f"Control {label} did not settle")
        first_tap = False
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    start = time.monotonic()
    shell("input", "tap", (x1 + x2) // 2, (y1 + y2) // 2)
    if bench:
        bench.add("automation.adb_tap_ms", (time.monotonic() - start) * 1000)
    if label == "Start set":
        if not device(text=label, packageName=APP).wait_gone(timeout=12):
            raise AssertionError("Set clock did not start")
        if bench:
            bench.add("journey.start_set_to_clock_ms", (time.monotonic() - start) * 1000)
    if expect:
        find(expect)
        if bench:
            action = re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")
            bench.add(f"journey.{action}_to_visible_ms", (time.monotonic() - start) * 1000)
    time.sleep(max(0, 0.35 - (time.monotonic() - start)) if expect else 0.35)


def reveal(label):
    """Scroll only within the current screen, using the rendered control's label."""
    for _ in range(4):
        if any(n.get("package") == APP and
               (n.get("content-desc") == label or
                (label != "Weight (kg)" and n.get("text") == label))
               for n in screen()):
            return
        device.swipe_ext("up", scale=0.4)
    find(label)


def fill(label, value):
    field = device(packageName=APP, description=label, className="android.widget.EditText")
    field.set_text(value, timeout=8)
    if "mInputShown=true" in shell("dumpsys", "input_method"):
        device.press("back")
        time.sleep(0.35)


def alert_button(title, choice):
    # Native Android alerts use uppercase buttons on some system images.
    find(title)
    device(packageName=APP, className="android.widget.Button",
           textMatches="(?i)" + re.escape(choice)).click(timeout=5)
    assert device(text=title).wait_gone(timeout=5)


def launch():
    global first_tap
    output = shell("am", "start", "-W", "-n", APP + "/.MainActivity")
    first_tap = True
    if bench:
        for key, value in re.findall(r"(TotalTime|WaitTime): (\d+)", output):
            bench.add("launch." + key + "_ms", int(value))


def stop():
    if bench:
        bench.snapshot()
    shell("am", "force-stop", APP)


def sql(query):
    # Polling for a Coach reply can overlap the app's SQLite commit.
    start = time.monotonic()
    output = shell("sqlite3", "-cmd", ".timeout 5000", f"/data/data/{APP}/files/SQLite/setlist.db", query)
    if bench:
        bench.add("automation.adb_sql_ms", (time.monotonic() - start) * 1000)
    return output


def chat():
    return json.loads(sql("SELECT value FROM settings WHERE key='chat'"))


def journal():
    return [json.loads(row) for row in sql("SELECT data FROM journal ORDER BY rowid").splitlines()]


def seed_chat(messages):
    stop()
    value = json.dumps(messages).replace("'", "''")
    sql(f"INSERT OR REPLACE INTO settings VALUES ('chat','{value}')")
    launch()


def prepare():
    if adb("emu", "avd", "name").splitlines()[0] != "Setlist_API35":
        raise RuntimeError("Only the dedicated Setlist_API35 test AVD is allowed")
    adb("root")
    adb("wait-for-device")
    if shell("id", "-u") != "0":
        raise RuntimeError("Use the default AOSP image for fixture access")
    shell("input", "keyevent", "KEYCODE_WAKEUP")
    shell("wm", "dismiss-keyguard")
    shell("wm", "density", 340)
    global device
    device = u2.connect(SERIAL)
    device.jsonrpc.setConfigurator({"waitForIdleTimeout": 100})
    print(adb("install", "-r", str(APK), timeout=120))


def seed_workout(label, key="rope", kg=40, reps=10, guide=None, extra=(), rest=300):
    step = {
        "id": key, "label": label, "kind": "sets", "kg": kg,
        "repsPerSet": reps, "target": 2, "restSeconds": rest, "details": "",
    }
    if guide:
        step["guideId"] = guide
    fixture = [{
        "role": "assistant", "content": "Ready",
        "plan": {"title": "Strength", "date": None, "steps": [step, *extra]},
        "session": {"current": key, "sets": {}, "done": [], "date": "2026-12-22"},
    }]
    seed_chat(fixture)
    find(label)


def send_message(message):
    # Exercise sending with the keyboard open. The tab bar hides while typing,
    # so wait for the control to settle instead of assuming its original bounds.
    tap("Ask Coach")
    device(description="Ask Coach").set_text(message)
    deadline = time.monotonic() + 5
    previous = None
    while time.monotonic() < deadline:
        button = find("Send")
        bounds = button.get("bounds")
        if button.get("enabled") == "true" and previous == bounds:
            break
        previous = bounds
        time.sleep(.25)
    else:
        raise AssertionError("Send did not settle after typing")
    tap("Send")
    if "mInputShown=true" in shell("dumpsys", "input_method"):
        device.press("back")


class AndroidTest(unittest.TestCase):
    def setUp(self):
        self.assertEqual(shell("pm", "clear", APP), "Success")
        shell("pm", "grant", APP, "android.permission.POST_NOTIFICATIONS")
        shell("appops", "set", APP, "SCHEDULE_EXACT_ALARM", "allow")
        start = time.monotonic()
        launch()
        find("Build a workout")
        if bench:
            bench.add("launch.train_ready_ms", (time.monotonic() - start) * 1000)

    def reopen(self, tab):
        stop()
        launch()
        tap(tab)


class JournalTests(AndroidTest):
    def test_treadmill_zone_validation_and_correction(self):
        reveal("Treadmill")
        tap("Treadmill", expect="Minutes")
        fill("Minutes", "20")
        fill("km/h", "6.5")
        fill("Moderate min", "16")
        fill("Vigorous min", "8")
        tap("Save workout")
        alert_button("Check your entry", "OK")
        self.assertEqual(journal(), [])
        fill("Vigorous min", "4")
        tap("Save workout", expect="Training log")
        self.reopen("Log")
        find("Treadmill")
        entry, = journal()
        self.assertEqual((entry["minutes"], entry["speed"], entry["moderate"], entry["vigorous"]),
                         (20, 6.5, 16, 4))
        self.assertIsNone(entry["peak"])

    def test_assisted_strength_with_zero_load(self):
        reveal("Strength exercise")
        tap("Strength exercise", expect="Exercise")
        fill("Exercise", "Dips")
        fill("Reps per set, separated by commas", "12,10,8")
        fill("Weight (kg)", "0")
        tap("Load ✓  ·  Switch to assistance")
        tap("Save workout", expect="Training log")
        find("Dips")
        entry, = journal()
        self.assertTrue(entry["assisted"])
        self.assertEqual(entry["sets"], [12, 10, 8])
        self.assertEqual(entry["kg"], 0)
        tap("Edit")
        fill("Weight (kg)", "15")
        tap("Cancel", expect="Training log")
        self.assertEqual(journal(), [entry])

    def test_note_delete_requires_confirmation(self):
        reveal("Training note")
        tap("Training note", expect="Notes")
        fill("Notes", "Mobility practice")
        tap("Save workout", expect="Mobility practice")
        tap("Delete")
        alert_button("Delete workout?", "Cancel")
        self.assertEqual(journal()[0]["notes"], "Mobility practice")
        tap("Delete")
        alert_button("Delete workout?", "Delete")
        self.reopen("Log")
        find("Training log")
        self.assertEqual(journal(), [])

    def test_android_back_navigates_hierarchy(self):
        # Editor opened from Train cancels back to Train instead of exiting the app.
        reveal("Treadmill")
        tap("Treadmill", expect="Save workout")
        device.press("back")
        find("Build a workout")
        # Quick set Setup -> Quick set -> Train home.
        tap("Open assisted pull-ups", expect="Complete set")
        tap("Setup", expect="Done")
        device.press("back")
        find("Complete set")
        device.press("back")
        find("Build a workout")
        # Non-home tab returns to Train home.
        tap("Settings", expect="Coach settings")
        device.press("back")
        find("Build a workout")
        # Workout Review & finish returns to the active workout on Back.
        seed_workout("Rows", kg=20)
        reveal("Review & finish")
        tap("Review & finish", expect="Save to log")
        device.press("back")
        find("Complete set")


class WorkoutTests(AndroidTest):
    def test_find_and_compare_catalog_models(self):
        tap("Technogym 3D catalog", expect="Machine or model number")
        fill("Machine or model number", "M000")
        find("No matching models")
        fill("Machine or model number", "M970")
        tap("View M970", expect="Chest Press")
        tap("Vertical", expect="Lower handles · Palms facing each other")
        tap("Half speed")
        # React Native reads this Android preference to suppress autoplay.
        scale = shell("settings", "get", "global", "transition_animation_scale")
        if scale != "null" and float(scale.replace(",", ".")) == 0:
            tap("Play", expect="Pause")
        tap("Pause", expect="Play")
        tap("Interactive 3D", expect="Close-up")
        tap("Horizontal", expect="Upper bars · Palms down")
        tap("Back to video", expect="Half speed")
        tap("Play", expect="Pause")
        tap("Try Chest Incline (M965)", expect="Chest Incline")
        tap("Previous", expect="Chest Press")
        tap("Catalog", expect="Machine or model number")
        tap("Close", expect="Build a workout")
        self.assertEqual(sql("SELECT count(*) FROM settings WHERE key='chat'"), "0")
        self.assertEqual(journal(), [])

    def test_swap_bench_resets_load_but_keeps_prescription(self):
        seed_workout("Flat bench press", kg=50, reps=8)
        self.assertTrue(device(description="Weight (kg)", text="50").wait(timeout=8))
        tap("Increase by 2.5 kg")
        self.assertEqual(chat()[0]["session"]["loads"]["rope"], 52.5)
        tap("Swap exercise", expect="Use Chest Press")
        tap("Use Chest Press", expect="Chest Press (M970)")
        stop()
        launch()
        find("Chest Press (M970)")
        workout = chat()[0]
        step, = workout["plan"]["steps"]
        self.assertEqual((step["target"], step["repsPerSet"], step["restSeconds"]), (2, 8, 300))
        self.assertNotIn("kg", step)
        self.assertNotIn("rope", workout["session"]["loads"])
        reveal("Complete set")
        tap("Complete set", expect="Skip rest")
        self.assertEqual(chat()[0]["session"]["sets"]["rope"], [{"reps": 8}])

    def test_reorder_and_skip_unavailable_exercise(self):
        other = {"id": "second", "label": "Rows", "kind": "sets",
                 "target": 1, "repsPerSet": 7, "details": ""}
        seed_workout("Squats", extra=[other])
        tap("Edit workout", expect="Edit current workout")
        def handle(label):
            node = find("Reorder " + label)
            x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
            return (x1 + x2) // 2, (y1 + y2) // 2

        shell("input", "swipe", *handle("Rows"), *handle("Squats"), 650)
        time.sleep(.35)
        self.assertLess(handle("Rows")[1], handle("Squats")[1])
        tap("Save changes", expect="Exercise 2 of 2")
        reveal("Skip exercise")
        tap("Skip exercise")
        device(resourceId="android:id/button1", packageName=APP).click(timeout=8)
        find("Exercise 1 of 2")
        self.assertEqual(chat()[0]["session"]["skipped"], ["rope"])
        tap("Complete set", expect="Review workout")
        tap("Save to log", expect="Training log")
        entry, = journal()
        self.assertEqual((entry["exercise"], entry["sets"]), ("Rows", [7]))

    def test_timed_workout_expires_and_logs(self):
        tap("Build a workout", expect="Exercise name")
        fill("Exercise name", "Stretch")
        tap("Timer", expect="Duration (1–3600 seconds)")
        fill("Duration (1–3600 seconds)", "3")
        tap("Save exercise", expect="Workout preview")
        tap("Start workout", expect="Stretch")
        tap("Start", expect="Running")
        find("Complete")
        self.assertEqual(journal(), [])
        tap("Complete exercise", expect="Review workout")
        tap("Save to log", expect="Training log")
        entry, = journal()
        self.assertEqual(entry["kind"], "note")
        self.assertIn("Stretch", entry["notes"])
        self.assertIn("3s", entry["notes"])

    def test_floating_workout_survives_rest_expiry(self):
        shell("appops", "set", APP, "SYSTEM_ALERT_WINDOW", "allow")
        self.addCleanup(shell, "appops", "set", APP, "SYSTEM_ALERT_WINDOW", "default")
        sql("INSERT OR REPLACE INTO settings VALUES ('floatingTimer','true')")
        seed_workout("Rows", kg=15, rest=8)
        hide = device(description="Hide timer until you return to Setlist", packageName=APP)
        device.press("home")
        self.assertTrue(hide.wait(timeout=6))
        hide.click()
        self.assertTrue(hide.wait_gone(timeout=5))
        launch()
        self.assertTrue(device(description="Weight (kg)", text="15").wait(timeout=8))
        tap("Complete set", expect="Skip rest")
        device.press("home")
        self.assertTrue(device(descriptionStartsWith="Rest, ", packageName=APP).wait(timeout=5))
        overtime = device(descriptionStartsWith="Rest over, +", packageName=APP)
        self.assertTrue(overtime.wait(timeout=12))
        time.sleep(6)  # Previous service removed the window five seconds after expiry.
        self.assertRegex(overtime.info["text"], r"^\+00:(0[5-9]|[1-5]\d)$")
        self.assertNotIn("started", chat()[0]["session"]["pace"]["rope"])
        overtime.click()
        tap("Start set")
        device.press("home")
        clock = device(descriptionStartsWith="Set, ", packageName=APP)
        self.assertTrue(clock.wait(timeout=5))
        clock.click()
        tap("Complete set", expect="Review workout")
        device.press("home")
        self.assertFalse(hide.wait(timeout=2))
        self.assertNotIn("setlist.overlay.TimerService", shell("dumpsys", "activity", "services", APP))

    def test_extend_rest_then_finish_early(self):
        seed_workout("Rows", kg=15)
        self.assertTrue(device(description="Weight (kg)", text="15").wait(timeout=8))
        tap("Complete set", expect="Skip rest")
        initial = chat()[0]["session"]["rest"]
        tap("+15s")
        stop()
        launch()
        find("Skip rest")
        self.assertEqual(chat()[0]["session"]["rest"], initial + 15000)
        tap("Skip rest", expect="Start set")
        reveal("Skip remaining sets")
        tap("Skip remaining sets")
        device(resourceId="android:id/button1", packageName=APP).click(timeout=8)
        find("Review workout")
        tap("Save to log", expect="Training log")
        entry, = journal()
        self.assertEqual((entry["sets"], entry["kg"]), ([10], 15))
        effort, = entry["efforts"]
        self.assertTrue(effort["skipped"])
        self.assertEqual(effort["restUntil"], initial + 15000)

    def test_build_stop_review_and_save(self):
        tap("Build a workout", expect="Exercise name")
        fill("Exercise name", "Rows")
        reveal("Save exercise")
        tap("Save exercise")
        tap("Start workout")
        find("Rows")
        tap("Complete set")
        find("Skip rest")
        tap("Coach")
        send_message("Stop my workout")
        tap("Keep workout")
        self.assertTrue(device(text="Keep workout").wait_gone(timeout=5))
        self.assertIn("rest", chat()[0]["session"])
        send_message("Stop my workout")
        tap("Stop and review")
        find("Review workout")
        self.assertNotIn("rest", chat()[0]["session"])
        self.assertEqual(sql("SELECT count(*) FROM journal"), "0")
        stop()
        launch()
        tap("Save to log")
        find("Rows")
        self.assertEqual(json.loads(sql("SELECT data FROM journal"))["sets"], [10])
        self.assertNotIn("session", chat()[0])
        stop()
        launch()
        find("Build a workout")
        tap("Log")
        find("Rows")
        find("1 set / 10 reps")

    def test_rest_restart_and_edit_weights(self):
        seed_workout("Chest press", "press", 25, 6)
        tap("Start set")
        start = chat()[0]["session"]["pace"]["press"]["started"]
        reveal("Weight (kg)")
        assert find("Weight (kg)").get("text") == "25"
        tap("Weight (kg)")
        # Focus collapses the animated guide when the keyboard opens.
        self.assertTrue(device(description="Exercise demonstration", packageName=APP).wait_gone(timeout=10))
        shell("input", "text", "42.5")
        self.assertTrue(device(description="Weight (kg)", text="42.5").wait(timeout=8))
        tap("Complete set")
        find("Skip rest")
        assert chat()[0]["session"]["sets"]["press"] == [{"reps": 6, "kg": 42.5}]
        tap("Weight (kg)")
        shell("input", "text", "30")
        time.sleep(0.5)
        stop()
        assert chat()[0]["session"]["loads"]["press"] == 30
        launch()
        tap("Skip rest")
        first = chat()[0]["session"]["pace"]["press"]["history"][0]
        assert first["skipped"] and first["started"] == start
        assert start < first["finished"] < first["restEnded"] < first["restUntil"]
        tap("Start set")
        stop()
        # Simulate spending over two minutes away, without changing Android's clock.
        messages = chat()
        messages[0]["session"]["pace"]["press"]["started"] -= 125000
        sql("UPDATE settings SET value='" + json.dumps(messages) + "' WHERE key='chat'")
        launch()
        find("Chest press")
        reveal("What made this set take longer? (optional)")
        tap("What made this set take longer? (optional)")
        shell("input", "text", "Equipment")
        shell("input", "keyevent", "KEYCODE_BACK")
        device.swipe_ext("down", scale=0.7)
        find("Exercise demonstration")
        reveal("Complete set")
        tap("Complete set")
        tap("Save to log")
        find("Edit")
        data = json.loads(sql("SELECT data FROM journal"))
        assert data["efforts"][1]["reason"] == "Equipment", data
        find("Equipment")
        assert data["sets"] == [6, 6] and data["kg"] is None, data
        assert data["notes"] == "6 reps @ 42.5 kg, 6 reps @ 30 kg", data
        tap("Edit")
        fill("Set 2 weight (kg)", "27.5")
        reveal("Save workout")
        tap("Save workout")
        find("Edit")
        edited = json.loads(sql("SELECT data FROM journal"))
        assert edited["efforts"][0] == data["efforts"][0]
        assert edited["efforts"][1] == dict(data["efforts"][1], kg=27.5)
        assert "30 kg" not in edited["notes"]

    def test_signed_out_queue(self):
        tap("Coach")
        tap("Coach model, Sol")
        find("GPT-6.2 Sol")
        find("GPT-6.1 Terra")
        tap("GPT-6.1 Terra")
        device(description="Fast mode for Terra").click(timeout=5)
        assert device(description="Fast mode for Terra", checked=True).wait(timeout=5)
        tap("GPT-6 Luna")
        tap("Done")
        find("Coach model, Luna")
        for message in ["First", "Second"]:
            if message == "Second":
                tap("Coach model, Luna")
                tap("GPT-6.1 Terra")
                tap("Done")
            fill("Ask Coach", message)
            tap("Send")
            assert device(description="Remove unsent message").wait(timeout=5)
            assert len([m for m in chat() if "pending" in m]) == (1 if message == "First" else 2)
        stop()
        launch()
        tap("Coach")
        find("Coach model, Terra")
        find("Second")
        assert [m["content"] for m in chat() if "pending" in m] == ["First", "Second"]
        assert [m["pending"]["model"] for m in chat() if "pending" in m] == ["gpt-6-luna", "gpt-6.1-terra"]
        assert [m["pending"]["fast"] for m in chat() if "pending" in m] == [False, True]

    def test_quick_set_undo(self):
        tap("Open assisted pull-ups")
        tap("Start set")
        tap("Complete set")
        tap("End rest")
        active = json.loads(sql("SELECT value FROM settings WHERE key='active'"))
        assert active["weights"] == [None], active
        assert active["pace"]["history"][0]["skipped"]
        tap("Setup")
        device(description="Weight (kg), blank if unknown").set_text("17.5")
        tap("Done")
        tap("Complete set")
        stop()
        launch()
        tap("Undo set")
        active = json.loads(sql("SELECT value FROM settings WHERE key='active'"))
        assert active["weights"] == [None] and active["kg"] == "17.5"
        assert len(active["pace"]["history"]) == 1

    def test_guide_and_drop_set(self):
        seed_workout("Lat pulldown", guide="lat")
        find("Exercise demonstration")
        assert not device(text="Half speed").exists
        device(description="Exercise demonstration", packageName=APP).long_click()
        find("Half speed")
        tap("Interactive 3D", expect="Back to video")
        assert not device(text="Drag to rotate").exists
        tap("Back to video", expect="Half speed")
        self.assertTrue(device(description="Weight (kg)", text="40").wait(timeout=8))
        tap("Start set")
        tap("Change mid-set")
        device(description="Reps already done").set_text("6")
        tap("Decrease by 5 kg")
        tap("Decrease by 5 kg")
        tap("Continue set")
        stop()
        launch()
        find("Reps")
        device(description="Reps").set_text("4")
        tap("Complete set")
        find("Skip rest")
        tap("Decrease by 2.5 kg")
        session = chat()[0]["session"]
        effort = session["pace"]["rope"]["history"][0]
        assert effort["started"] < effort["finished"]
        assert session["loads"]["rope"] == 27.5
        assert session["sets"]["rope"][0]["reps"] == 10
        assert effort["parts"] == [{"kg": 40, "reps": 6}, {"kg": 30, "reps": 4}]

    def check_machine(self, label, model):
        seed_workout(label, guide="curl")
        assert device(textContains=model).exists(timeout=10)
        tap("Start set")
        device(description="Exercise demonstration", packageName=APP).long_click()
        tap("Half speed")
        tap("Interactive 3D")
        find("Back to video")
        assert not device(text="Drag to rotate").exists
        tap("Back to video", expect="Half speed")
        self.assertTrue(device(description="Weight (kg)", text="40").wait(timeout=8))
        reveal("Decrease by 2.5 kg")
        tap("Decrease by 2.5 kg")
        self.assertTrue(device(description="Weight (kg)", text="37.5").wait(timeout=8))
        reveal("Complete set")
        tap("Complete set")
        find("Skip rest")
        session = chat()[0]["session"]
        assert session["sets"]["rope"] == [{"kg": 37.5, "reps": 10}]
        assert session["pace"]["rope"]["history"][0]["started"]

    def test_leg_curl(self):
        self.check_machine("Cable leg curl", "M990")

    def test_leg_extension(self):
        self.check_machine("Leg extension", "M991")

    def test_leg_press(self):
        self.check_machine("Leg press", "M951")

    def test_permission_nudge(self):
        stop()
        shell("pm", "revoke", APP, "android.permission.POST_NOTIFICATIONS")
        shell("appops", "set", APP, "SCHEDULE_EXACT_ALARM", "deny")
        launch()
        find("Allow workout permissions")
        find("Allow Notifications")
        find("Allow Alarms & reminders")
        tap("Settings")
        find("Permissions & alerts")
        find("Allow notifications")
        tap("Train")
        find("Allow workout permissions")
        shell("pm", "grant", APP, "android.permission.POST_NOTIFICATIONS")
        shell("appops", "set", APP, "SCHEDULE_EXACT_ALARM", "allow")
        shell("input", "keyevent", "KEYCODE_HOME")
        launch()
        find("Build a workout")
        self.assertTrue(device(text="Allow workout permissions").wait_gone(timeout=6))

    def test_motion_recording(self):
        tap("Settings")
        reveal("Enable motion recording")
        tap("Enable motion recording")
        find("Stop motion recording")
        seed_workout("Lat pulldown", guide="lat")
        find("Exercise 1 of 1 · REC")
        tap("Start set")
        time.sleep(0.6)
        tap("Complete set")
        find("Skip rest")
        files = shell("ls", f"/data/data/{APP}/files/motion-logs").splitlines()
        self.assertTrue(any(name.endswith(".jsonl") for name in files), files)
        content = shell("cat", f"/data/data/{APP}/files/motion-logs/{files[0]}")
        rows = [json.loads(line) for line in content.splitlines() if line.strip()]
        kinds = {r["k"] for r in rows}
        events = [r.get("ev") for r in rows if r["k"] == "e"]
        self.assertIn("meta", kinds)
        self.assertIn("s", kinds)
        self.assertIn("start_set", events)
        self.assertIn("complete_set", events)


PROMPT = "Can you give me a workout plan for tomorrow"
FILES = f"/data/data/{APP}/files/e2e-"


def start_request():
    stop()
    shell("touch", FILES + "enabled")
    launch()
    tap("Coach")
    find("Coach model, Sol")
    send_message(PROMPT)
    wait_for_request()


def wait_for_request():
    deadline = time.monotonic() + 15
    while shell("sh", "-c", f"test -s {FILES}request && echo ready || echo waiting") != "ready":
        if time.monotonic() > deadline:
            raise AssertionError("No Coach request. Rebuild the emulator test APK.")
        time.sleep(.25)


def reply_to_coach(output):
    wait_for_request()
    shell("rm", FILES + "request")
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "reply.json"
        path.write_text(json.dumps({"output": [output]}))
        adb("push", str(path), FILES + "tmp")
        shell("mv", FILES + "tmp", FILES + "reply")


def coach_case(labels=None, responder=None):
    start = time.monotonic()
    start_request()
    with tempfile.TemporaryDirectory() as tmp:
        request = Path(tmp) / "request.gz"
        reply = Path(tmp) / "reply.json"
        adb("pull", FILES + "request", str(request))
        decoded = gzip.decompress(request.read_bytes())
        body = json.loads(decoded)
        if bench:
            bench.add("coach.request_bytes", request.stat().st_size)
            bench.add("coach.uncompressed_bytes", len(decoded))
            bench.add("coach.compression_pct", 100 * (1 - request.stat().st_size / len(decoded)))
        assert body["input"][-1] == {"role": "user", "content": PROMPT}
        assert body["model"] == "gpt-6.2-sol"
        assert "Power House" in json.loads(body["input"][0]["content"])["trainingGuidance"]
        tomorrow = str(date.fromisoformat(body["date"]) + timedelta(days=1))
        if responder:
            generated = responder(request, reply)
        else:
            plan = {"title": "Strength", "date": tomorrow, "steps": [
                {"kind": "sets", "label": label, "target": 3, "repsPerSet": 10, "kg": 20}
                for label in labels
            ]}
            reply.write_text(json.dumps({"output": [{
                "type": "function_call", "name": "plan",
                "arguments": json.dumps({"mode": "create", "reply": "Ready", "plan": plan})
            }]}))
        if bench:
            bench.add("coach.reply_bytes", reply.stat().st_size)
        adb("push", str(reply), FILES + "tmp")
        shell("mv", FILES + "tmp", FILES + "reply")
    deadline = time.monotonic() + 15
    while chat()[-1]["role"] != "assistant":
        if time.monotonic() > deadline:
            raise AssertionError("Coach reply never reached chat")
        time.sleep(.25)
    result = chat()[-1]
    if bench:
        bench.add("coach.scenario_to_reply_ms", (time.monotonic() - start) * 1000)
    if labels == ["Rope pushdown"]:
        assert result.get("cardUnavailable") and "plan" not in result
        find("Coach couldn’t load the card. No changes were applied.")
        assert not device(description="Start workout").exists
        return
    assert "plan" in result and not result.get("cardUnavailable"), result
    assert result["plan"]["date"] == tomorrow
    names = [s["label"] for s in result["plan"]["steps"]]
    if responder and generated:
        assert names == [step["label"] for step in generated["steps"]], result
        assert 2 <= len(names) <= 4 and len(names) == len(set(names)), names
    if labels:
        normalized = {"M990 Seated Leg Curl": "Leg Curl (M990)", "Leg extension (M991)": "Leg Extension (M991)",
                      "Chest press": "Chest Press (M970)", "Machine biceps curl": "Arm Curl (M992)"}
        assert names == [normalized.get(name, name) for name in labels], names
    for _ in range(6):
        if device(description="Start workout").exists(timeout=1):
            break
        device.swipe_ext("up", scale=.5)
    tap("Start workout")
    assert chat()[-1]["session"]["current"]
    stop()
    launch()
    find(names[0])
    assert chat()[-1]["session"]["current"]


class NetworkTests(AndroidTest):
    """Use native Android HTTP on loopback. No external API or credentials."""
    def test_slow_history_fallback_omits_raw_journal(self):
        from android_network import coach_server
        stop()
        shell("touch", FILES + "loopback")
        # High-entropy notes make accidental full-journal uploads obvious.
        sql("""WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<15)
            INSERT INTO journal SELECT 'recent-' || i, json_object(
            'kind','strength','date','2026-12-01','exercise','Chest press',
            'sets',json('[10,9]'),'kg',i+20,'assisted',json('false'),
            'notes','private-note-' || hex(randomblob(1900))) FROM n""")
        with coach_server(adb) as link:
            link.finish.set()
            launch()
            tap("Coach")
            send_message("Compare this with last week")
            find("Two reps in reserve.")
            self.assertEqual(len(link.lookups), 1)
            self.assertEqual(len(link.requests), 1)
            request = link.requests[0]
            print(f'  lookup {link.lookups[0]} B, fallback {request["size"]} B')
            self.assertLess(request["size"], 2300)
            self.assertNotIn(b"private-note-", request["raw"])
            context = json.loads(json.loads(request["raw"])["input"][0]["content"])
            self.assertNotIn("recent", context)
            self.assertEqual(len(context["workoutHistory"]), 12)

    def test_large_photo_keeps_local_copy_and_sends_only_observations_to_coach(self):
        # A bundled gym image exercises native decoding and JPEG conversion.
        self.check_photo(ROOT / "assets/press-gym.png")

    def test_detailed_photo_fits_the_mobile_upload_window(self):
        # A reproducible, noisy source puts much more pressure on JPEG than
        # the bundled image. No personal photographs or external requests.
        from random import Random
        from PIL import Image
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "noise.jpg"
            pixels = Random(21).randbytes(1800 * 1200)
            Image.frombytes("L", (1800, 1200), pixels).save(path, quality=88)
            self.check_photo(path)

    def check_photo(self, source):
        from android_network import coach_server
        shell("touch", FILES + "loopback")
        name = "chat-abc.jpg"
        target = f"/data/data/{APP}/cache/{name}"
        adb("push", str(source), target)
        with coach_server(adb) as link:
            link.finish.set()
            seed_chat([{"role": "user", "content": "Check this", "photo": name,
                        "pending": {"id": "test-photo", "state": "queued"}}])
            tap("Coach")
            find("Two reps in reserve.")
            self.assertEqual(len(link.photos), 1)
            self.assertLess(link.photos[0], 56 * 1024)
            self.assertGreaterEqual(max(link.photo_sizes[0]), 576)
            self.assertEqual(int(shell("stat", "-c", "%s", target)), source.stat().st_size)
            self.assertEqual(len(link.requests), 1)
            self.assertNotIn(b"base64", link.requests[0]["raw"])
            self.assertIn(b"Gym photo", link.requests[0]["raw"])
            self.assertEqual(chat()[0]["photoDescription"], "Gym photo")
            print(f"  JPEG request {link.photos[0]} B")

    def test_mobile_link_and_reconnect(self):
        from android_network import coach_server
        shell("touch", FILES + "loopback")
        with coach_server(adb) as link:
            # A timer keeps ticking while the radio reconnects. A retry of
            # this question must still rejoin the original paid generation.
            seed_chat([{"role": "assistant", "content": "Rest",
                        "widget": {"kind": "timer", "label": "Rest", "target": 180,
                                   "until": int(time.time() * 1000) + 180000}}])
            tap("Coach")
            find("Coach model, Sol")
            send_message("How many reps today?")
            try:
                # The server withholds the final output until we see a UTF-8
                # fragment on the actual screen. Partial text cannot be saved.
                find("خذ وقتك…")
                self.assertEqual(len(chat()), 2)
                self.assertEqual(chat()[-1]["pending"]["state"], "sending")
            finally:
                link.finish.set()
            find("Two reps in reserve.")
            send_message("Why is that?")
            find("Keep the last rep controlled.")
            self.assertEqual([m["content"] for m in chat()], [
                "Rest", "How many reps today?", "Two reps in reserve.", "Why is that?", "Keep the last rep controlled.",
            ])
            self.assertEqual(len(link.requests), 3)
            first, second, retry = link.requests
            self.assertNotEqual(first["key"], second["key"])
            self.assertEqual(second["key"], retry["key"])
            self.assertEqual(second["raw"], retry["raw"])
            self.assertEqual(second["base"], first["key"])
            self.assertEqual(retry["base"], second["key"])
            self.assertLess(second["size"], 260)
            self.assertLess(retry["size"], 200)
            events = json.loads(sql("SELECT value FROM settings WHERE key='coachEvents'"))
            self.assertEqual([e["stage"] for e in events].count("retry"), 1)
            self.assertNotIn("خذ وقتك", json.dumps(events, ensure_ascii=False))
            for name, request in zip(("first", "followup", "retry"), link.requests):
                print(f"  {name} upload {request['size']} B")
                if bench:
                    bench.add("coach." + name + "_bytes", request["size"])

    def test_airplane_mode_interrupts_a_live_preview(self):
        from android_network import coach_server
        stop()
        shell("touch", FILES + "loopback")
        self.assertEqual(shell("cmd", "connectivity", "airplane-mode"), "disabled")
        with coach_server(adb, drop=0) as link:
            launch()
            tap("Coach")
            find("Coach model, Sol")
            send_message("How should I warm up?")
            find("خذ وقتك…")
            try:
                # The local ADB reverse socket stays up in airplane mode, so
                # only a network state change can release this pending read.
                shell("cmd", "connectivity", "airplane-mode", "enable")
                find("Offline · Saved on this phone")
                self.assertEqual(len(chat()), 1)
                self.assertEqual(chat()[0]["pending"]["state"], "queued")
            finally:
                shell("cmd", "connectivity", "airplane-mode", "disable")
            find("Keep the last rep controlled.")
            self.assertEqual(len(chat()), 2)
            self.assertEqual(len(link.requests), 2)
            self.assertEqual(link.requests[0]["key"], link.requests[1]["key"])
            self.assertEqual(link.requests[0]["raw"], link.requests[1]["raw"])

    def test_offline_questions_read_the_current_workout(self):
        from android_network import coach_server
        shell("touch", FILES + "loopback")
        self.assertEqual(shell("cmd", "connectivity", "airplane-mode"), "disabled")
        with coach_server(adb) as link:
            try:
                shell("cmd", "connectivity", "airplane-mode", "enable")
                seed_workout("Rows", reps=8, extra=[
                    {"id": "next", "kind": "sets", "label": "Chest press", "target": 3, "details": ""},
                ])
                original = chat()[0]
                tap("Coach")
                find("Coach model, Sol")
                tap("Sets left")
                find("Rows · 0 of 2 sets done, 2 left.")
                self.assertEqual(chat(), [original])
                send_message("كم عدة بالخطة؟")
                self.assertIn("8 تكرار", chat()[-1]["content"])
                tap("Next exercise")
                find("Next exercise · Chest press")
                self.assertEqual(chat()[0], original)
                self.assertEqual(len(chat()), 3)
                self.assertFalse(any("pending" in m for m in chat()))
                send_message("Should I change the weight?")
                find("Offline · Saved on this phone")
                queued = chat()
                self.assertEqual(queued[-1]["pending"]["state"], "queued")
                tap("Rep target")
                find("Rows · 8 reps per set.")
                self.assertEqual(chat(), queued)
                self.assertFalse(link.requests)
            finally:
                shell("cmd", "connectivity", "airplane-mode", "disable")

    def test_offline_timer_and_queued_question(self):
        from android_network import coach_server
        stop()
        shell("touch", FILES + "loopback")
        original = shell("cmd", "connectivity", "airplane-mode")
        self.assertEqual(original, "disabled", "Start the test AVD with airplane mode off")
        with coach_server(adb) as link:
            link.finish.set()
            try:
                shell("cmd", "connectivity", "airplane-mode", "enable")
                launch()
                tap("Coach")
                find("Coach model, Sol")
                tap("Rest 90s")
                self.assertEqual(chat()[-1]["widget"]["target"], 90)
                send_message("How many reps today?")
                find("Offline · Saved on this phone")
                self.assertEqual(chat()[-1]["pending"]["state"], "queued")
                self.assertFalse(chat()[-1]["pending"].get("retries"))
                self.assertFalse(link.requests)
            finally:
                shell("cmd", "connectivity", "airplane-mode", "disable")
            find("Two reps in reserve.")
            self.assertEqual(len(link.requests), 1)


class ExportTests(AndroidTest):
    def test_coach_export(self):
        self.assertNotIn("DEBUGGABLE", shell("dumpsys", "package", APP))
        day = shell("date", "+%F")
        start = int(shell("date", "-d", day + " 00:00:00", "+%s")) * 1000
        end = int(shell("date", "-d", str(date.fromisoformat(day) + timedelta(days=1)) +
                        " 00:00:00", "+%s")) * 1000
        events = json.dumps([
            {"at": start, "stage": "failed", "messageId": "p", "reason": "http", "status": 401},
            {"at": end, "stage": "queued", "messageId": "SECRET"},
        ])
        sql(f"INSERT OR REPLACE INTO settings VALUES ('coachEvents','{events}')")
        seed_chat([
            {"role": "assistant", "at": end - 1, "content": "Done",
             "widget": {"kind": "timer", "label": "Rest", "target": 60}},
            {"role": "user", "at": start, "content": "مرحبا Bearer SECRET", "photoDescription": "SECRET"},
            {"role": "user", "at": start - 1, "content": "SECRET"},
            {"role": "user", "at": end, "content": "SECRET"},
        ])
        find("Build a workout")
        uri = "content://" + APP + ".coach/today"
        # Even the AVD's privileged fixture process must be rejected.
        denied = subprocess.run(["adb", "-s", SERIAL, "shell", "content", "read", "--uri", uri],
                                capture_output=True, timeout=10)
        self.assertIn(b"ADB shell only", denied.stdout + denied.stderr)
        adb("unroot")
        try:
            adb("wait-for-device")
            self.assertEqual(shell("id", "-u"), "2000")
            command = ["node", "scripts/coach-chat.mjs", SERIAL]
            invalid = subprocess.run(command + ["2026-02-30", "--dev"], cwd=ROOT,
                                     capture_output=True, timeout=10)
            self.assertNotEqual(invalid.returncode, 0)
            self.assertEqual(invalid.stdout, b"")
            for value, action in [(day, "Cancel"), ("today", "Allow once"), (day, "Allow once")]:
                with subprocess.Popen(command + [value, "--dev"], cwd=ROOT, stdout=subprocess.PIPE,
                                      stderr=subprocess.PIPE, encoding="utf-8") as request:
                    alert_button(f"Share Coach chat for {day}?", action)
                    output, error = request.communicate(timeout=10)
                    if action == "Cancel":
                        self.assertNotEqual(request.returncode, 0)
                        self.assertEqual(output, "")
                        continue
                    self.assertEqual(request.returncode, 0, error)
                    self.assertNotIn("SECRET", output)
                    data = json.loads(output)
                    self.assertEqual(data["day"], day)
                    self.assertEqual([e["status"] for e in data["events"]], [401])
                    self.assertEqual([m["at"] for m in data["messages"]], [start, end - 1])
                    self.assertEqual(data["messages"][0]["content"], "مرحبا Bearer [redacted]")
                    self.assertEqual(data["messages"][1]["widget"]["target"], 60)
            device.press("home")
            self.assertTrue(device(packageName=APP).wait_gone(timeout=5))
            background = subprocess.run(command + ["today", "--dev"], cwd=ROOT,
                                        capture_output=True, timeout=10)
            self.assertNotEqual(background.returncode, 0)
            self.assertEqual(background.stdout, b"")
        finally:
            adb("root")
            adb("wait-for-device")


class CoachTests(AndroidTest):
    def test_suggest_weights_during_workout(self):
        shell("touch", FILES + "enabled")
        seed_workout("Horizontal leg press", "press", kg=0)
        before = chat()[0]
        tap("Coach")
        tap("Ask Coach to edit", expect="Cancel plan edit")
        send_message("Please suggest weights to the exercises")
        reply_to_coach({"type": "message", "content": [{"text": "Try 15 kg."}]})
        plan = before["plan"]
        plan["steps"][0]["kg"] = 15
        reply_to_coach({
            "type": "function_call", "name": "plan",
            "arguments": json.dumps({"mode": "revise", "reply": "Updated", "plan": plan}),
        })
        tap("Expand workout, Strength", expect="2 × 10 reps · 15 kg")
        self.assertEqual(chat()[-1]["session"], before["session"])
        self.assertEqual(chat()[-1]["plan"], plan)
        tap("Resume")
        reveal("Weight (kg)")
        self.assertEqual(find("Weight (kg)").get("text"), "15")
        self.assertEqual(journal(), [])

    def test_revision_keeps_tracked_lift_once(self):
        extra = {"id": "back", "label": "Upper Back", "kind": "sets",
                 "target": 3, "repsPerSet": 8, "details": ""}
        seed_workout("Chest Press (M970)", "press", extra=[extra])
        reveal("Complete set")
        tap("Complete set", expect="Skip rest")
        before = chat()[0]
        stop()
        shell("touch", FILES + "enabled")
        launch()
        tap("Coach")
        send_message("Put upper back first")
        press = before["plan"]["steps"][0]
        plan = {**before["plan"], "steps": [{**extra, "id": "press"}, {**press, "id": "back"}]}
        reply_to_coach({
            "type": "function_call", "name": "plan",
            "arguments": json.dumps({"mode": "revise", "reply": "Order updated", "plan": plan}),
        })
        find("Order updated")
        after = chat()[-1]
        self.assertEqual([s["id"] for s in after["plan"]["steps"]], ["back", "press"])
        self.assertEqual(after["session"]["sets"], before["session"]["sets"])
        self.assertEqual(after["session"]["current"], "press")

    def test_compare_rows_and_append(self):
        seed_workout("Lat pulldown", "lat")
        tap("Coach")
        send_message("Show me row machines")
        tap("See Pulley (M914)", expect="Pulley (M914)")
        reveal("Add to workout")
        tap("Add to workout", expect="Exercise name")
        before = chat()
        reveal("Save exercise")
        tap("Save exercise")
        find("Added to Strength")
        device.press("back")
        self.reopen("Coach")
        after = chat()
        self.assertEqual(after[0]["session"], before[0]["session"])
        self.assertEqual(after[0]["plan"]["steps"][:-1], before[0]["plan"]["steps"])
        self.assertEqual(after[0]["plan"]["steps"][-1]["label"], "Pulley (M914)")
        self.assertEqual(after[1:], before[1:])

    def test_remember_and_forget_before_next_request(self):
        tap("Settings", expect="Coach profile")
        fill("Coach profile", "Evening training")
        tap("Coach")
        tap("Memory", expect="What should Coach remember?")
        fill("What should Coach remember?", "Old preference")
        tap("Save memory", expect="Old preference")
        tap("Forget")
        alert_button("Forget this note?", "Forget")
        find("Saved notes · 0/20")
        fill("What should Coach remember?", "Short sessions")
        tap("Save memory", expect="Short sessions")
        tap("Close")
        start_request()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "context.gz"
            adb("pull", FILES + "request", str(path))
            payload = json.loads(gzip.decompress(path.read_bytes()))
        context = json.loads(payload["input"][0]["content"])
        self.assertEqual(context["profile"], "Evening training")
        self.assertEqual(context["savedPreferences"], ["Short sessions"])
        self.assertNotIn("Old preference", json.dumps(payload))
        self.assertEqual(chat()[-1]["pending"]["state"], "sending")
        self.assertFalse(device(description="Cancel message").exists)

    def test_new_chat_preserves_active_progress(self):
        seed_workout("Rows")
        tap("Complete set", expect="Skip rest")
        workout = chat()[0]
        tap("Coach")
        send_message("Check my form")
        find("Sign in from Settings to send")
        tap("New chat")
        alert_button("Start a new chat?", "New chat")
        self.reopen("Coach")
        remaining, = chat()
        self.assertEqual(remaining["plan"], workout["plan"])
        self.assertEqual(remaining["session"], workout["session"])
        tap("Resume", expect="Skip rest")
        self.assertEqual(journal(), [])

    def test_clear_diagnostics_keeps_queued_message(self):
        tap("Coach")
        send_message("Keep this message")
        find("Sign in from Settings to send")
        queued = chat()
        events = sql("SELECT value FROM settings WHERE key='coachEvents'")
        self.assertIn("queued", events)
        self.assertNotIn("Keep this message", events)
        tap("Settings")
        reveal("Clear diagnostics")
        tap("Clear diagnostics", expect="Clear Coach diagnostics?")
        tap("Clear")
        self.reopen("Coach")
        find("Keep this message")
        self.assertEqual(chat(), queued)
        self.assertEqual(sql("SELECT value FROM settings WHERE key='coachEvents'"), "[]")

    def test_correct_coach_card_reps_without_logging(self):
        seed_widget("sets", "Lat pulldown", 2, repsPerSet=10)
        tap("Complete set", expect="1 / 2")
        fill("Reps this set", "8")
        tap("Complete set", expect="Complete")
        self.assertEqual(chat()[0]["widget"]["setReps"], [10, 8])
        tap("Undo", expect="1 / 2")
        fill("Reps this set", "9")
        tap("Complete set", expect="Complete")
        self.reopen("Coach")
        find("2 / 2")
        self.assertEqual(chat()[0]["widget"]["setReps"], [10, 9])
        self.assertEqual(journal(), [])

    def test_interrupted_request_resumes_automatically(self):
        start_request()
        find("Coach is replying")
        original = chat()[-1]["pending"]
        self.assertEqual(original["state"], "sending")
        stop()
        shell("rm", FILES + "request")
        launch()
        tap("Coach")
        wait_for_request()
        pending = chat()[-1]["pending"]
        self.assertEqual(pending["id"], original["id"])
        self.assertEqual(pending["retries"], 1)
        self.assertFalse(device(description="Retry message").exists)
        self.assertFalse(device(description="Cancel message").exists)
        with tempfile.TemporaryDirectory() as tmp:
            reply = Path(tmp) / "reply.json"
            reply.write_text(json.dumps({"output": [{"type": "message", "content": [{"text": "Delivered"}]}]}))
            adb("push", str(reply), FILES + "tmp")
            shell("mv", FILES + "tmp", FILES + "reply")
        find("Delivered")
        self.assertFalse(device(description="Coach is replying").exists)
        self.assertEqual([m["content"] for m in chat()], [PROMPT, "Delivered"])

    def test_unavailable_equipment(self):
        coach_case(["Rope pushdown"])

    def test_focus_plan_keeps_direct_lifts(self):
        coach_case(["Chest press", "Machine biceps curl", "Lat pulldown", "Upper Back"])

    def test_machine_model_numbers(self):
        coach_case(["M990 Seated Leg Curl", "Leg extension (M991)"])


def live_coach(request, reply):
    # Keep the real credential on the host. Never forward it across redirects.
    connection = http.client.HTTPSConnection("kestrel-667f9182.up.railway.app", timeout=80)
    try:
        connection.request("POST", "/v1/setlist/coach", request.read_bytes(), {
            "Authorization": "Bearer " + os.environ["SETLIST_E2E_TOKEN"],
            "Content-Type": "application/json",
            "Content-Encoding": "gzip",
        })
        response = connection.getresponse()
        if response.status != 200:
            raise RuntimeError(f"Kestrel returned HTTP {response.status}")
        reply.write_bytes(response.read())
    finally:
        connection.close()


def seed_widget(kind, label, target, **extra):
    seed_chat([{"role": "assistant", "content": label,
                "widget": {"kind": kind, "label": label, "target": target, **extra}}])
    tap("Coach", expect=label)


class AgentTests(AndroidTest):
    def drive(self, goal, allowed, finish, limit=7):
        history = bench.actions
        for _ in range(len(history), limit):
            visible = {node.get(attr) for node in screen() if node.get("package") == APP
                       for attr in ("content-desc", "text")}
            options = sorted(visible.intersection(allowed))
            self.assertTrue(options, f"No allowed controls after {history}")
            action = agent.choose(goal, history, options)
            # Resolve the selected label again after inference. Never execute model code.
            tap(action)
            history.append(action)
            if action == finish:
                return
        self.fail(f"Agent exceeded {limit} actions: {history}")

    def test_timed_quick_set(self):
        self.drive(
            "Open assisted pull-ups. Start timing the set, complete it, then end rest.",
            {"Open assisted pull-ups", "Setup", "Start set", "Complete set",
             "End rest", "Undo set", "Back to Train", "Close", "Done"},
            "End rest",
        )
        active = json.loads(sql("SELECT value FROM settings WHERE key='active'"))
        self.assertEqual(len(active["sets"]), 1)
        effort = active["pace"]["history"][0]
        self.assertLess(effort["started"], effort["finished"])
        self.assertTrue(effort["skipped"])

    def test_choose_model(self):
        self.drive(
            "Open Coach and change its model from Sol to GPT-6 Luna.",
            {"Train", "Log", "Coach", "Coach model, Sol", "Coach model, Terra",
             "GPT-6.2 Sol", "GPT-6.1 Terra", "GPT-6 Luna", "Done"},
            "GPT-6 Luna",
        )
        tap("Done")
        find("Coach model, Luna")
        stop()
        launch()
        tap("Coach")
        find("Coach model, Luna")

    def test_generated_workout(self):
        coach_case(responder=agent.plan)

    def test_finish_prescribed_sets(self):
        seed_workout("Rows", kg=20, reps=8)
        self.drive(
            "Complete both sets at the prefilled 20 kg, skipping the rest between them. "
            "Save the completed workout to the log.",
            {"Complete set", "Skip rest", "+15s",
             "Start set", "Save to log", "Continue workout"},
            "Save to log",
        )
        find("Training log")
        entry, = journal()
        self.assertEqual((entry["exercise"], entry["kg"], entry["sets"]), ("Rows", 20, [8, 8]))
        self.assertNotIn("session", chat()[0])

    def test_pause_adjust_and_resume_timer(self):
        seed_widget("timer", "Recovery", 300)
        goal = "Start the recovery timer, pause it, add 15 seconds while paused, then resume."
        controls = {"Start", "Pause", "+15s", "−15s", "Resume", "Restart", "Reset"}
        self.drive(goal, controls, "Pause")
        paused = chat()[0]["widget"]
        self.assertNotIn("until", paused)
        self.drive(goal, controls, "Resume")
        self.assertEqual(bench.actions, ["Start", "Pause", "+15s", "Resume"])
        self.reopen("Coach")
        find("Running")
        timer = chat()[0]["widget"]
        self.assertIn("until", timer)
        self.assertEqual(timer["value"], paused["value"] + 15)
        self.assertEqual(timer["target"], 300)
        tap("Reset", expect="Start")
        self.assertNotIn("until", chat()[0]["widget"])

    def test_remove_offline_question(self):
        tap("Coach")
        send_message("Unsaved question")
        find("Sign in from Settings to send")
        tap("Train")
        self.drive(
            "Return to Coach and remove the unsent message without starting a new chat.",
            {"Train", "Log", "Coach", "Settings", "Remove unsent message", "New chat", "Memory"},
            "Remove unsent message",
        )
        self.reopen("Coach")
        find("Ask Coach")
        self.assertEqual(chat(), [])
        self.assertEqual(journal(), [])


class LiveTests(AndroidTest):
    def test_live_plan(self):
        coach_case(responder=live_coach)


class AndroidResult(unittest.TextTestResult):
    def startTest(self, test):
        super().startTest(test)
        if bench:
            bench.start(test.id().removeprefix("__main__."))

    def stopTest(self, test):
        if bench:
            bench.finish(not any(t == test for t, _ in self.errors + self.failures))
        super().stopTest(test)

    def capture(self, test):
        out = ROOT / ".private" / "android-failure" / test.id()
        try:
            out.mkdir(parents=True, exist_ok=True)
            device.screenshot(str(out / "screen.png"))
            (out / "screen.xml").write_text(device.dump_hierarchy(), encoding="utf-8")
            print("Failure artifacts:", out)
        except Exception as error:
            print("Could not save failure artifacts:", error)

    def addError(self, test, err):
        super().addError(test, err)
        self.capture(test)

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.capture(test)


if __name__ == "__main__":
    groups = {
        "export": [ExportTests],
        "workout": [WorkoutTests, JournalTests],
        "coach": [CoachTests],
        "network": [NetworkTests],
        "all": [JournalTests, WorkoutTests, CoachTests, NetworkTests],
        "agent": [AgentTests],
        "live": [LiveTests],
    }
    parser = argparse.ArgumentParser()
    parser.add_argument("--suite", choices=groups, default="all")
    parser.add_argument("--port", type=int, default=5576)
    parser.add_argument("--case", help="Run tests whose names contain this string")
    parser.add_argument("--benchmark", action="store_true")
    parser.add_argument("--repeat", type=int, default=1)
    args = parser.parse_args()
    if args.port % 2 or not 5554 <= args.port <= 5682:
        parser.error("Use an even emulator console port")
    SERIAL = f"emulator-{args.port}"
    if args.suite == "live" and not os.getenv("SETLIST_E2E_TOKEN"):
        parser.error("Live testing requires SETLIST_E2E_TOKEN")
    if args.repeat < 1 or (args.suite == "live" and args.repeat != 1):
        parser.error("Use a positive repeat count. Live calls cannot be repeated.")
    if not __debug__:
        parser.error("Run without Python optimization so assertions are enabled")
    loader = unittest.TestLoader()
    if args.case:
        loader.testNamePatterns = [f"*{args.case}*"]
    tests = unittest.TestSuite(loader.loadTestsFromTestCase(cls)
                               for _ in range(args.repeat) for cls in groups[args.suite])
    if not tests.countTestCases():
        parser.error("No matching tests")
    prepare()
    if args.benchmark or args.suite == "agent" or args.repeat > 1:
        from android_bench import Benchmark
        bench = Benchmark(ROOT, APK, shell, APP, args.suite)
    if args.suite == "agent":
        from android_agent import LocalAgent
        agent = LocalAgent(bench)
        bench.meta["model"] = agent.model
    result = unittest.TextTestRunner(stream=sys.stdout, resultclass=AndroidResult, verbosity=2).run(tests)
    if bench:
        for warning in sorted(bench.warnings):
            print("Benchmark warning:", warning)
    raise SystemExit(0 if result.wasSuccessful() else 1)
