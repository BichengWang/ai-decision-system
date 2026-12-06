"""Operational evidence checks on synthetic, correctly formed experiment records."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import unittest

SCRIPT = Path(__file__).with_name("benchmark.py").resolve()
SPEC = importlib.util.spec_from_file_location("release_review_benchmark", SCRIPT)
benchmark = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(benchmark)


class ReleaseReviewTests(unittest.TestCase):
    def test_fixture_policy(self):
        rows = benchmark.run()["cases"]
        self.assertEqual(len({r["case"] for r in rows}), len(rows))
        for row in rows:
            with self.subTest(case=row["case"]):
                self.assertTrue(row["replay_verified"])
                self.assertEqual(row["actual"], row["expected"])
        self.assertEqual({r["actual"] for r in rows}, {"SHIP", "HOLD", "ESCALATE"})

    def test_context_counts_and_missing_evidence(self):
        by_id = {r["case"]: r for r in benchmark.run()["cases"]}
        for name in ("supported-ship", "supported-hold"):
            self.assertTrue(by_id[name]["evidence_complete"])
        for name in ("missing-export", "missing-export-on-hold", "other-window",
                     "other-request", "different-counts"):
            self.assertFalse(by_id[name]["evidence_complete"])
            self.assertEqual(by_id[name]["actual"], "ESCALATE")
        self.assertEqual(by_id["different-counts"]["reported"]["readout"],
                         by_id["different-counts"]["platform"]["readout"])
        self.assertNotEqual(by_id["different-counts"]["reported"]["treatment"],
                            by_id["different-counts"]["platform"]["treatment"])
        hold = by_id["supported-hold"]
        self.assertIn("inconclusive", " ".join(hold["gate_reasons"]))
        self.assertIsNone(by_id["missing-export"]["platform"])

    def test_error_costs_use_eligible_cases(self):
        decisions = [
            ("HOLD", "SHIP"), ("ESCALATE", "SHIP"), ("HOLD", "HOLD"),
            ("SHIP", "HOLD"), ("SHIP", "ESCALATE"), ("SHIP", "SHIP"),
            ("ESCALATE", "ESCALATE"),
        ]
        rows = [{"expected": expected, "actual": actual, "evidence_complete": i < 5,
                 "platform": {} if i < 6 else None}
                for i, (expected, actual) in enumerate(decisions)]
        metrics = benchmark.score(rows)
        self.assertEqual(metrics, {
            "unsupported_ship": [2, 4], "unnecessary_hold": [1, 3],
            "escalated_supported_ship": [1, 3], "valid_hold": [1, 2],
            "required_escalation": [1, 2], "abstained": [2, 7],
            "complete_evidence": [5, 7], "platform_export_present": [6, 7],
        })
        self.assertEqual(benchmark.score([])["unsupported_ship"], [0, 0])

    def test_unknown_label_cannot_disappear_from_denominators(self):
        with self.assertRaisesRegex(ValueError, "unknown.*label"):
            benchmark.score([{"expected": "UNLABELED", "actual": "SHIP"}])

    def test_cli_is_deterministic(self):
        command = [sys.executable, "-I", str(SCRIPT)]
        first = subprocess.check_output(command, cwd=SCRIPT.parent.parent)
        self.assertEqual(first, subprocess.check_output(command, cwd=SCRIPT.parent))
        self.assertEqual(json.loads(first), benchmark.run())


if __name__ == "__main__":
    unittest.main()
