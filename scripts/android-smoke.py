"""Run against the disposable Setlist_API35 AVD. Resets Setlist Dev only."""
import json
import re
import uiautomator2 as u2
import shlex
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

SERIAL = "emulator-5576"
APP = "com.nasooholabi.setlist"
APK = Path(__file__).resolve().parents[1] / "android/app/build/outputs/apk/release/app-release.apk"


def adb(*args, timeout=30):
    return subprocess.check_output(
        ["adb", "-s", SERIAL, *args], timeout=timeout, encoding="utf-8"
    ).strip()


def shell(*args):
    return adb("shell", shlex.join(map(str, args)))


def screen():
    return list(ET.fromstring(device.dump_hierarchy()).iter("node"))


def find(label):
    deadline = time.monotonic() + 14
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
                        return node
    raise AssertionError(f"Missing {label!r}. Visible: {labels}")


def tap(label):
    node = find(label)
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    shell("input", "tap", (x1 + x2) // 2, (y1 + y2) // 2)
    time.sleep(0.35)


def launch():
    shell("am", "start", "-W", "-n", APP + "/.MainActivity")


def stop():
    shell("am", "force-stop", APP)


def sql(query):
    return shell("sqlite3", f"/data/data/{APP}/files/SQLite/setlist.db", query)


def chat():
    return json.loads(sql("SELECT value FROM settings WHERE key='chat'"))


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
    assert shell("pm", "clear", APP) == "Success"
    shell("pm", "grant", APP, "android.permission.POST_NOTIFICATIONS")
    shell("appops", "set", APP, "SCHEDULE_EXACT_ALARM", "allow")
    launch()
    find("Setup")
    stop()
    fixture = [{
        "role": "assistant", "content": "Ready",
        "plan": {"title": "Strength", "date": None, "steps": [{
            "id": "press", "label": "Chest press", "kind": "sets",
            "kg": 25, "repsPerSet": 6, "target": 2, "restSeconds": 300, "details": ""
        }]},
        "session": {"current": "press", "sets": {}, "done": [], "date": "2026-12-22"}
    }]
    sql("INSERT OR REPLACE INTO settings VALUES ('chat','" + json.dumps(fixture) + "')")
    launch()
    find("Chest press")
    print("PASS: cold launch and persisted workout")


def run():
    prepare()
    assert find("Weight (kg)").get("text") != "25"
    tap("Start set")
    start = chat()[0]["session"]["pace"]["press"]["started"]
    tap("Weight (kg)")
    shell("input", "text", "42.5")
    tap("Complete set")
    find("Skip rest")
    assert chat()[0]["session"]["sets"]["press"] == [{"reps": 6, "kg": 42.5}]
    print("PASS: completed set with the keyboard open")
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
    print("PASS: measured set duration and early rest end")
    tap("Start set")
    stop()
    # Simulate spending over two minutes away, without changing Android's clock.
    messages = chat()
    messages[0]["session"]["pace"]["press"]["started"] -= 125000
    sql("UPDATE settings SET value='" + json.dumps(messages) + "' WHERE key='chat'")
    launch()
    tap("What made this set take longer? (optional)")
    shell("input", "text", "Equipment")
    shell("input", "keyevent", "KEYCODE_BACK")
    tap("Complete set")
    tap("Save to log")
    find("Edit")
    data = json.loads(sql("SELECT data FROM journal"))
    assert data["efforts"][1]["reason"] == "Equipment", data
    find("Equipment")
    print("PASS: long-set check-in and saved reason")
    assert data["sets"] == [6, 6] and data["kg"] is None, data
    assert data["notes"] == "6 reps @ 42.5 kg, 6 reps @ 30 kg", data
    print("PASS: rest edit, process restart, mixed weights saved to Log")
    tap("Edit")
    device(description="Set 2 weight (kg)").set_text("27.5")
    if not device(text="Save workout").exists:
        device.swipe_ext("up", scale=0.5)
    tap("Save workout")
    find("Edit")
    edited = json.loads(sql("SELECT data FROM journal"))
    assert edited["efforts"][0] == data["efforts"][0]
    assert edited["efforts"][1] == dict(data["efforts"][1], kg=27.5)
    assert "30 kg" not in edited["notes"]
    print("PASS: corrected one load without changing timing")
    tap("Coach")
    tap("Coach model, Sol")
    find("GPT-6.2 Sol")
    find("GPT-6.1 Terra")
    tap("GPT-6 Luna")
    find("Coach model, Luna")
    for message in ["First", "Second"]:
        tap("Ask Coach")
        shell("input", "text", message)
        tap("Send")
    stop()
    launch()
    tap("Coach")
    find("Coach model, Luna")
    find("Second")
    assert [m["content"] for m in chat() if "pending" in m] == ["First", "Second"]
    assert [m["pending"]["model"] for m in chat() if "pending" in m] == ["gpt-6-luna"] * 2
    print("PASS: signed-out Coach queue survives restart")
    tap("Train")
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
    print("PASS: standalone tracker, unknown weight, early rest, restart and undo")

    stop()
    cable = [{
        "role": "assistant", "content": "Ready",
        "plan": {"title": "Strength", "date": None, "steps": [{
            "id": "rope", "label": "Rope pushdown", "guideId": "ropePushdown",
            "kind": "sets", "kg": 40, "target": 2, "repsPerSet": 10, "details": ""
        }]},
        "session": {"current": "rope", "sets": {}, "done": [], "date": "2026-12-22"}
    }]
    sql("INSERT OR REPLACE INTO settings VALUES ('chat','" + json.dumps(cable) + "')")
    launch()
    tap("How to: Rope pushdown")
    find("High pulley / Rope")
    time.sleep(2)
    tap("Pause")
    tap("Reset view")
    tap("Close")
    tap("Use suggested 40 kg")
    print("PASS: cable guide, 3D playback and return to workout")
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
    print("PASS: timed drop set across restart and one-tap next load")

    for label, model in [("Cable leg curl", "M990"), ("Leg extension", "M991"), ("Leg press", "HORIZONTAL PRESS")]:
        stop()
        step = cable[0]["plan"]["steps"][0]
        step.update(label=label, guideId="curl")
        sql("INSERT OR REPLACE INTO settings VALUES ('chat','" + json.dumps(cable) + "')")
        launch()
        assert device(textContains=model).exists(timeout=10)
        tap("Start set")
        tap("Pause")
        tap("Hide figure")
        tap("Show figure")
        tap("Reset view")
        tap("Play")
        tap("Use suggested 40 kg")
        tap("Decrease by 2.5 kg")
        tap("Complete set")
        find("Skip rest")
        session = chat()[0]["session"]
        assert session["sets"]["rope"] == [{"kg": 37.5, "reps": 10}]
        assert session["pace"]["rope"]["history"][0]["started"]
        print("PASS:", model, "Focus controls and timed load")


if __name__ == "__main__":
    run()
