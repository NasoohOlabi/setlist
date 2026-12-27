"""Fast checks for the benchmark math and agent boundaries. No device or server needed."""
import csv
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from android_agent import LocalAgent
from android_bench import Benchmark, compare, network, summarize, write_journeys


class BenchmarkTests(unittest.TestCase):
    def test_device_traffic_excludes_loopback_and_sums_interfaces(self):
        traffic = network("""
        lo: 99 5 0 0 0 0 0 0 99 5 0 0 0 0 0 0
        wlan0: 10 1 0 1 0 0 0 0 20 2 0 0 0 0 0 0
        eth0: 2 1 0 0 0 0 0 0 3 2 1 0 0 0 0 0""")
        self.assertEqual(traffic["device.rx_bytes"], 12)
        self.assertEqual(traffic["device.tx_bytes"], 23)
        self.assertEqual(traffic["device.rx_drops"], 1)
        self.assertEqual(traffic["device.tx_errors"], 1)

    def test_nearest_rank_p95(self):
        self.assertEqual(summarize([3]), (1, 3, 3, 3, 3, 3))
        self.assertEqual(summarize(list(range(20, 0, -1))), (20, 1, 10.5, 10.5, 19, 20))

    def test_compare_repetitions_by_case_and_handle_zero_baseline(self):
        with tempfile.TemporaryDirectory() as tmp:
            before, after = Path(tmp) / "before", Path(tmp) / "after"
            for directory, samples in [(before, [0, 0]), (after, [2, 4])]:
                directory.mkdir()
                bench = Benchmark.__new__(Benchmark)
                bench.directory, bench.meta, bench.warnings = directory, {}, set()
                bench.runs = [{"case": "one", "passed": True, "metrics": {"latency": [v]}} for v in samples]
                bench.save()
            compare(before, after)
            with (after / "comparison.csv").open(newline="", encoding="utf-8") as file:
                median = next(row for row in csv.DictReader(file) if row["stat"] == "median")
            self.assertEqual(float(median["delta"]), 3)
            self.assertEqual(median["delta_pct"], "")
            self.assertEqual(median["after_n"], "2")

    def test_journey_report_keeps_failed_attempts_and_distinguishes_zero_from_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            write_journeys(directory, [
                {"case": "timer", "passed": False, "metrics": {}},
                {"case": "log", "passed": True, "metrics": {"case.jank_pct": [0]}},
                {"case": "timer", "passed": True, "metrics": {"case.seconds": [4.25]}},
            ])
            with (directory / "journeys.csv").open(newline="", encoding="utf-8") as file:
                first, other, last = csv.DictReader(file)
            self.assertEqual((first["passed"], first["case.jank_pct"]), ("False", ""))
            self.assertEqual((other["attempt"], other["case.jank_pct"]), ("1", "0"))
            self.assertEqual((last["attempt"], last["case.seconds"]), ("2", "4.25"))

    def test_agent_rejects_unavailable_action(self):
        agent = LocalAgent.__new__(LocalAgent)
        with patch.object(agent, "generate", return_value={"action": "Delete"}):
            with self.assertRaises(AssertionError):
                agent.choose("Start", [], ["Start set", "Setup"])

    def test_agent_requires_a_final_structured_answer(self):
        response = {
            "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
            "choices": [{"finish_reason": "stop", "message": {
                "content": "", "reasoning_content": '{"action":"Start"}',
            }}],
        }
        agent = LocalAgent.__new__(LocalAgent)
        agent.bench, agent.model = Mock(), "local"
        with patch.object(agent, "request", return_value=response) as request:
            with self.assertRaisesRegex(AssertionError, "no final JSON"):
                agent.choose("Start", [], ["Start"])
            payload = json.loads(request.call_args.args[1])
            self.assertEqual(payload["reasoning_effort"], "none")
            self.assertEqual(payload["response_format"]["type"], "json_schema")

    def test_agent_fails_closed_without_a_loaded_model(self):
        with patch.object(LocalAgent, "request", return_value={"models": []}):
            with self.assertRaises(RuntimeError):
                LocalAgent(None)


if __name__ == "__main__":
    unittest.main()
