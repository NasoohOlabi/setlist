"""Per-case performance observations. The sampler never drives the UI."""
from collections import defaultdict
import csv
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import json
import math
import platform
import re
import shutil
import statistics
import subprocess
import threading
import time

import psutil


def summarize(values):
    ordered = sorted(values)
    return (len(values), ordered[0], statistics.mean(values), statistics.median(values),
            ordered[math.ceil(0.95 * len(values)) - 1], ordered[-1])


def network(text):
    totals = defaultdict(int)
    for line in text.splitlines():
        if ":" not in line:
            continue
        name, data = line.split(":", 1)
        if name.strip() == "lo":
            continue
        fields = data.split()
        for direction, start in [("rx", 0), ("tx", 8)]:
            for i, unit in enumerate(("bytes", "packets", "errors", "drops")):
                totals[f"device.{direction}_{unit}"] += int(fields[start + i])
    return totals


class Benchmark:
    def __init__(self, root, apk, shell, app, suite):
        self.shell, self.app = shell, app
        self.gpu = shutil.which("nvidia-smi")
        self.hz = int(shell("getconf", "CLK_TCK"))
        self.runs = []
        self.warnings = set()
        self.processes = defaultdict(list)
        for process in psutil.process_iter(["name"]):
            name = (process.info["name"] or "").lower()
            if name.startswith(("lm studio", "llmster")):
                self.processes["lmstudio"].append(process)
            if name.startswith("qemu-system"):
                self.processes["qemu"].append(process)
        now = datetime.now(timezone.utc)
        self.directory = root / ".private" / "benchmarks" / (now.strftime("%Y%m%d-%H%M%S") + "-" + suite)
        self.directory.mkdir(parents=True, exist_ok=True)
        self.meta = {
            "utc": now.isoformat(), "suite": suite, "host": platform.platform(),
            "logical_cpus": psutil.cpu_count(), "ram_bytes": psutil.virtual_memory().total,
            "apk_sha256": hashlib.sha256(apk.read_bytes()).hexdigest(),
            "apk_bytes": apk.stat().st_size, "android": shell("getprop", "ro.build.fingerprint"),
            "resolution": shell("wm", "size"), "density": shell("wm", "density"),
        }
        if not self.gpu:
            self.warnings.add("nvidia-smi unavailable")
        print("Benchmark reports:", self.directory)

    def add(self, name, value):
        self.samples[name].append(round(value, 4))

    def counters(self):
        values = network(self.shell("cat", "/proc/net/dev"))
        for group, processes in self.processes.items():
            for process in processes:
                try:
                    cpu = process.cpu_times()
                    values[group + ".cpu_ms"] += (cpu.user + cpu.system) * 1000
                    for key, value in process.io_counters()._asdict().items():
                        values[group + "." + key] += value
                except psutil.Error:
                    self.warnings.add(f"{group} process set changed or inaccessible")
        for prefix, counters in [("net", psutil.net_io_counters()), ("disk", psutil.disk_io_counters()),
                                 ("cpu", psutil.cpu_stats())]:
            if counters:
                for key, value in counters._asdict().items():
                    values[f"host.{prefix}.{key}"] = value
        return values

    def start(self, name):
        self.samples = defaultdict(list)
        self.actions = []
        self.name = name
        self.initial = self.counters()
        self.start_time = time.monotonic()
        self.done = threading.Event()
        self.worker = threading.Thread(target=self.sample, daemon=True)
        self.worker.start()

    def sample(self):
        psutil.cpu_percent()
        while not self.done.wait(1):
            try:
                self.add("host.cpu_pct", psutil.cpu_percent())
                self.add("host.available_bytes", psutil.virtual_memory().available)
                self.add("host.swap_used_bytes", psutil.swap_memory().used)
                self.add("runner.rss_bytes", psutil.Process().memory_info().rss)
                for group, processes in self.processes.items():
                    try:
                        # num_threads() on Windows walks the whole process table per PID.
                        self.add(group + ".rss_bytes", sum(p.memory_info().rss for p in processes))
                    except psutil.Error:
                        self.warnings.add(f"{group} process set changed or inaccessible")
                text = self.shell("sh", "-c", f'p=$(pidof -s {self.app}); '
                                  'cat /proc/meminfo; if [ -n "$p" ]; then cat /proc/$p/status 2>/dev/null || true; fi')
                for key, value in re.findall(r"^(VmRSS|VmHWM|VmSwap|Threads|MemAvailable):\s+(\d+)", text, re.M):
                    name = {"Threads": "app.threads", "MemAvailable": "device.available_kib"}.get(
                        key, "app." + key.lower() + "_kib")
                    self.add(name, int(value))
                if self.gpu:
                    self.sample_gpu()
            except Exception as error:
                self.warnings.add(str(error)[:200])

    def sample_gpu(self):
        metrics = {"utilization.gpu": "busy_pct", "utilization.memory": "memory_busy_pct",
                   "memory.used": "vram_mib", "temperature.gpu": "temperature_c",
                   "power.draw": "power_w", "clocks.sm": "core_mhz", "clocks.mem": "memory_mhz"}
        rows = subprocess.check_output(
            [self.gpu, "--query-gpu=" + ",".join(metrics), "--format=csv,noheader,nounits"],
            text=True, timeout=4)
        for i, row in enumerate(rows.splitlines()):
            for name, value in zip(metrics.values(), row.split(",")):
                try:
                    self.add(f"gpu{i}." + name, float(value))
                except ValueError:
                    self.warnings.add(f"GPU {i} has no {name} reading")

    def snapshot(self):
        """Read cumulative process counters once before each restart and test end."""
        try:
            pid = self.shell("pidof", "-s", self.app)
            info = self.shell("cat", f"/proc/{pid}/stat", f"/proc/{pid}/io")
            fields = info.splitlines()[0].rsplit(")", 1)[1].split()
            self.add("app.cpu_ms", (int(fields[11]) + int(fields[12])) * 1000 / self.hz)
            self.add("app.minor_faults", int(fields[7]))
            self.add("app.major_faults", int(fields[9]))
            for key, value in re.findall(r"^(\w+): (\d+)", info, re.M):
                self.add("app.io." + key, int(value))
            memory = self.shell("dumpsys", "meminfo", "-s", self.app)
            for key, value in re.findall(r"(TOTAL PSS|TOTAL RSS|Java Heap|Native Heap|Graphics|Code|Stack):\s+(\d+)", memory):
                self.add("app." + key.lower().replace(" ", "_") + "_kib", int(value))
            for key, value in re.findall(r"(Views|Activities|AppContexts|Local Binders|Proxy Binders|Parcel count|WebViews):\s+(\d+)", memory):
                self.add("app." + key.lower().replace(" ", "_"), int(value))
            graphics = self.shell("dumpsys", "gfxinfo", self.app)
            for key, value in re.findall(r"^(Total frames rendered|Janky frames|Number [A-Za-z ]+): (\d+)", graphics, re.M):
                self.add("ui." + key.lower().replace(" ", "_"), int(value))
            for p, value in re.findall(r"^(\d+)th percentile: (\d+)ms", graphics, re.M):
                self.add(f"ui.frame_p{p}_ms", int(value))
        except Exception as error:
            self.warnings.add(f"{self.name} process snapshot: {error}"[:200])

    def finish(self, passed):
        elapsed = time.monotonic() - self.start_time
        end = self.counters()
        self.done.set()
        self.worker.join()
        self.snapshot()
        self.add("case.seconds", elapsed)
        self.add("case.passed", int(passed))
        for key, value in end.items():
            if key in self.initial and value >= self.initial[key]:
                delta = value - self.initial[key]
                self.add(key, delta)
                if "bytes" in key:
                    self.add(key + "_per_s", delta / elapsed)
                if key.endswith(".cpu_ms"):
                    self.add(key.removesuffix("_ms") + "_one_core_pct", delta / (elapsed * 10))
        for key, values in list(self.samples.items()):
            if key.startswith(("app.io.", "app.cpu_ms", "app.minor_faults", "app.major_faults", "lm.")) and key not in (
                "lm.tokens_per_second", "lm.time_to_first_token"
            ):
                self.add("case." + key, sum(values))
        self.add("case.agent_taps", len(self.actions))
        for key in ("app.io.read_bytes", "app.io.write_bytes", "lm.request_bytes", "lm.response_bytes"):
            if key in self.samples:
                self.add("case." + key + "_per_s", sum(self.samples[key]) / elapsed)
        frames = sum(self.samples.get("ui.total_frames_rendered", []))
        if frames:
            self.add("case.jank_pct", sum(self.samples["ui.janky_frames"]) * 100 / frames)
        if "app.cpu_ms" in self.samples:
            self.add("case.app_cpu_one_core_pct", sum(self.samples["app.cpu_ms"]) / (elapsed * 10))
        for key in ("app.vmhwm_kib", "app.total_pss_kib", "lmstudio.rss_bytes", "qemu.rss_bytes"):
            if key in self.samples:
                self.add("case.peak_" + key, max(self.samples[key]))
        for key in ("automation.adb_tap_ms", "launch.TotalTime_ms", "lm.request_bytes"):
            if key in self.samples:
                self.add("case.count_" + key.split(".")[0], len(self.samples[key]))
        self.runs.append({"case": self.name, "passed": passed, "actions": self.actions, "metrics": self.samples})
        self.save()

    def save(self):
        report = {"environment": self.meta, "warnings": sorted(self.warnings), "runs": self.runs}
        (self.directory / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        write_journeys(self.directory, self.runs)
        groups = defaultdict(list)
        for run in self.runs:
            for metric, values in run["metrics"].items():
                groups[run["case"], metric].extend(values)
        with (self.directory / "summary.csv").open("w", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            writer.writerow(["case", "metric", "samples", "min", "mean", "median", "p95", "max"])
            for key, values in sorted(groups.items()):
                writer.writerow([*key, *(round(x, 4) for x in summarize(values))])


def write_journeys(directory, runs):
    """Keep each attempt visible, including failures and unavailable counters."""
    columns = [
        "case.seconds", "launch.train_ready_ms", "case.app.cpu_ms", "case.app_cpu_one_core_pct",
        "case.peak_app.total_pss_kib", "case.peak_app.vmhwm_kib", "case.jank_pct",
        "case.app.io.read_bytes", "case.app.io.write_bytes", "device.rx_bytes_per_s",
        "device.tx_bytes_per_s", "case.agent_taps", "case.lm.total_tokens", "case.lm.latency_ms",
    ]
    attempts = defaultdict(int)
    with (directory / "journeys.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["case", "attempt", "passed", *columns])
        for run in runs:
            name, metrics = run["case"], run["metrics"]
            attempts[name] += 1
            writer.writerow([name, attempts[name], run["passed"],
                             *(metrics[key][0] if metrics.get(key) else "" for key in columns)])


def compare(before, after):
    def read(directory):
        with (directory / "summary.csv").open(newline="", encoding="utf-8") as file:
            return {(row["case"], row["metric"]): row for row in csv.DictReader(file)}

    baseline, current = read(before), read(after)
    common = sorted(baseline.keys() & current.keys())
    if not common:
        raise SystemExit("No common cases and metrics to compare")
    destination = after / "comparison.csv"
    with destination.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["case", "metric", "stat", "before_n", "after_n", "before", "after", "delta", "delta_pct"])
        for key in common:
            old, new = baseline[key], current[key]
            for stat in ("mean", "median", "p95", "max"):
                left, right = float(old[stat]), float(new[stat])
                change = round((right - left) * 100 / left, 3) if left else ""
                writer.writerow([*key, stat, old["samples"], new["samples"], left, right, round(right-left, 4), change])
    print(f"Compared {len(common)} case/metric pairs in {destination}")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Compare two Setlist benchmark directories")
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    arguments = parser.parse_args()
    compare(arguments.before, arguments.after)
