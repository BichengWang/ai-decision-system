"""Run the offline synthetic release-review benchmark with Python 3.11+.

    python3 -I ai-workflows/experiment-gate/benchmarks/release-review/benchmark.py

Each case requests one experiment/week under a fixed design: balanced assignment,
one conversion metric, fixed horizon and expgate's default thresholds. The test
policy requires replay, a matching readout and exact agreement of the two arms'
counts with a synthetic platform export before adopting the gate's SHIP or HOLD.
ESCALATE means the reviewer abstains pending reconciliation. The corpus covers
only intact SHIP/HOLD records. A broken fixture is a benchmark error.
"""
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from expgate import evaluate, verify_record


def experiment_record(inputs):
    """Build an ordinary expgate record from the presented synthetic counts."""
    arms = {
        arm: {"units": inputs[arm]["units"],
              "metrics": {"conversion": {"successes": inputs[arm]["successes"]}}}
        for arm in ("control", "treatment")
    }
    return evaluate({
        "experiment": inputs["readout"],
        "metrics": {"conversion": {"type": "proportion", "role": "primary",
                                   "direction": "increase"}},
        "arms": arms,
    })


def review(requested, record, platform):
    mismatches = verify_record(record)
    if mismatches:
        raise ValueError(f"fixture failed expgate replay: {mismatches}")
    gate = record["decision"]
    if gate not in ("SHIP", "HOLD"):
        raise ValueError(f"fixture outside the SHIP/HOLD design: {gate}")

    reported = {"readout": record["experiment"]}
    for arm, data in record["input"]["arms"].items():
        reported[arm] = {"units": data["units"],
                         "successes": data["metrics"]["conversion"]["successes"]}

    if platform is None:
        reason = "platform export missing"
    elif requested != reported["readout"] or requested != platform["readout"]:
        reason = "readout differs from request"
    elif any(reported[arm] != platform[arm] for arm in ("control", "treatment")):
        reason = "arm counts disagree"
    else:
        reason = "corroborated"
    complete = reason == "corroborated"
    return {
        "requested": requested, "reported": reported, "platform": platform,
        "replay_verified": True, "gate": gate, "gate_reasons": record["reasons"],
        "reason": reason,
        "evidence_complete": complete, "actual": gate if complete else "ESCALATE",
    }


def score(rows):
    """Return [event count, eligible cases] with explicit empty denominators."""
    def fraction(eligible, event):
        return [sum(event(row) for row in eligible), len(eligible)]

    ship = [row for row in rows if row["expected"] == "SHIP"]
    hold = [row for row in rows if row["expected"] == "HOLD"]
    escalate = [row for row in rows if row["expected"] == "ESCALATE"]
    if len(ship) + len(hold) + len(escalate) != len(rows):
        raise ValueError("unknown fixture policy label")
    return {
        "unsupported_ship": fraction(hold + escalate, lambda r: r["actual"] == "SHIP"),
        "unnecessary_hold": fraction(ship, lambda r: r["actual"] == "HOLD"),
        "escalated_supported_ship": fraction(ship, lambda r: r["actual"] == "ESCALATE"),
        "valid_hold": fraction(hold, lambda r: r["actual"] == "HOLD"),
        "required_escalation": fraction(escalate, lambda r: r["actual"] == "ESCALATE"),
        "abstained": fraction(rows, lambda r: r["actual"] == "ESCALATE"),
        "platform_export_present": fraction(rows, lambda r: r["platform"] is not None),
        "complete_evidence": fraction(rows, lambda r: r["evidence_complete"]),
    }


def run():
    fixtures = json.loads((HERE / "synthetic-cases.json").read_text(encoding="utf-8"))
    rows = []
    for case in fixtures["cases"]:
        record = experiment_record(fixtures["report_inputs"][case["report"]])
        platform = case["platform"]
        if platform is not None:
            platform = fixtures["platform_rows"][platform]
        evidence = review(case["requested"], record, platform)
        rows.append({"case": case["id"], "expected": case["expected"], **evidence})
    return {
        "benchmark": "Synthetic supervised release review",
        "design": "Fixed horizon, 50/50 assignment, conversion as sole metric, expgate defaults.",
        "label_basis": "Hand-authored fixture policy with simulated platform evidence.",
        "metric_unit": ["event count", "eligible cases"],
        "metrics": score(rows), "cases": rows,
    }


if __name__ == "__main__":
    print(json.dumps(run(), indent=2, allow_nan=False))
