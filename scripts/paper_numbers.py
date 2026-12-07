#!/usr/bin/env python3
"""Check the numbers in docs/paper/paper.tex against the committed results.

    python3 scripts/paper_numbers.py

Compares every cell of Tables 1 and 2, and the counts the text quotes, with the
files that docs/paper/README.md lists under "Where the numbers come from", and
runs the offline release-review example. Exits 1 at the first disagreement.
Python 3.11+.
"""
from collections import Counter
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
PAPER = ROOT / "docs" / "paper" / "paper.tex"
SWEEP = ROOT / "scripts" / "conformance" / "results" / "results.json"
REWRITES = ROOT / "scripts" / "conformance" / "rewrite-study" / "results" / "cases.jsonl"
SCHEMA6 = ROOT / "scripts" / "conformance" / "rewrite-study" / "schema6-results.json"
RELEASE = ROOT / "ai-workflows" / "experiment-gate" / "benchmarks" / "release-review" / "benchmark.py"

E1_COLUMNS = ("edits", "baseline_rejects", "verifier_rejects", "only_verifier_rejects",
              "only_baseline_rejects", "both_accept")
E2_ROWS = {
    "stale-digest": "Stale digest", "recomputed-digest": "Recomputed digest",
    "key-holder-resigning": "Key-holder re-signing", "valid-value": "Valid-value change",
    "targeted": "Targeted rewrite", "approval-transfer": "Approval transfer",
    "omission": "Execution omission", "version-downgrade": "Version downgrade",
    "duplicate-key": "Duplicate key",
}
# E3 as Section 5 states it: matched cases, then rejections by schema 5 replay,
# the strict schema 6 check and schema 6 replay.
E3_QUOTED = {
    "approval-chronology": [4, 0, 0, 4], "approval-transfer": [4, 0, 4, 4],
    "execution-omitted": [4, 0, 0, 0], "review-note": [4, 0, 0, 0], "valid": [8, 0, 0, 0],
}
E3_CHECKS = {
    "r5": lambda row: row["v5_replay_exit"] != 0,
    "h6": lambda row: bool(row["v6_hash_schema_reasons"]),
    "r6": lambda row: row["v6_replay_exit"] != 0,
}


def require(condition, message):
    if not condition:
        raise SystemExit(f"paper_numbers: {message}")


def table_rows(table):
    """Each body row's cells by its first cell; the first row with cells is the header."""
    rows = [line for line in table.splitlines() if "&" in line]
    cells = {}
    for row in rows[1:]:
        label, *values = (cell.strip() for cell in row.strip().removesuffix("\\\\").split("&"))
        cells[label] = tuple(value.replace(",", "") for value in values)
    return cells


def compare(name, table, expected):
    expected = {label: tuple(map(str, values)) for label, values in expected.items()}
    found = table_rows(table)
    differences = {label: (found.get(label), expected.get(label))
                   for label in sorted(found.keys() | expected.keys()) if found.get(label) != expected.get(label)}
    require(not differences, f"{name} differs from the results (paper, results): {differences}")
    print(f"{name}: {len(expected)} rows match")


def rejects(row, check):
    return row["checks"][check]["outcome"] == "reject"


def count(rows, predicate):
    return sum(1 for row in rows if predicate(row))


def check_sweep(table):
    results = json.loads(SWEEP.read_text(encoding="utf-8"))
    require(results["counts"]["total"] == {"valid": 56, "tampered": 64, "invalid": 65, "total": 185},
            "the vectors are not 56 valid, 64 tampered and 65 invalid")
    require(all(kind["verifier_exit_code_as_manifest"] == kind["vectors"]
                for kind in results["baseline"]["total"].values()),
            "a package verifier does not return a vector's declared exit")
    total = results["mutations"]["total"]
    compare("E1 (Table 1)", table, {
        mode.title(): [total[mode]["baseline_strict"][column] for column in E1_COLUMNS]
        for mode in ("stale", "resealed")
    })
    exits = total["resealed"]["baseline_strict"]["exit_codes"]
    require((exits["1"]["baseline_accepts"], exits["2"]["baseline_accepts"]) == (2263, 112),
            "the verifier-only split is not 2,263 mismatches and 112 input rejections")
    require(all(total[mode][key] == 0 for mode in total for key in ("errors", "crashed")),
            "E1 has execution errors")
    opa = results["caller_path"]["total"]["resealed"]["detected"]
    require(opa == 3474, f"the OPA run rejects {opa} resealed edits, not 3,474")
    by_kind = {"action": [0, 0], "other": [0, 0]}
    for row in results["mutations"]["by_type"]:
        kind = "action" if row["project"] == "decision-control" and row["record_type"].startswith("record.") else "other"
        by_kind[kind][0] += row["resealed"]["baseline_strict"]["only_verifier_rejects"]
        by_kind[kind][1] += row["resealed"]["baseline_strict"]["edits"]
    require(by_kind == {"action": [464, 1212], "other": [1911, 3002]},
            f"verifier-only resealed rejections by kind (rejects, edits) are {by_kind}")


def rewrite_cells(rows):
    applicable = count(rows, lambda row: row["checks"]["witness"]["outcome"] != "out-of-scope")
    return [len(rows), *(count(rows, lambda row, check=check: rejects(row, check))
                         for check in ("stronger_schema", "replay", "receipt", "signature")),
            f"{count(rows, lambda row: rejects(row, 'witness'))}/{applicable}"]


def check_rewrites(table):
    rows = [json.loads(line) for line in REWRITES.read_text(encoding="utf-8").splitlines()]
    require(Counter(row["corpus"] for row in rows) == {"conformance": 185, "generated": 168, "development": 8},
            "the rewrite study does not have 185 + 168 + 8 rows")
    require(not any(check["outcome"] == "error" for row in rows for check in row["checks"].values()),
            "the rewrite study has execution errors")
    generated = [row for row in rows if row["corpus"] == "generated"]
    adverse = [row for row in generated if row["truth"] == "adverse"]
    valid = [row for row in generated if row["truth"] == "valid"]
    require((len(adverse), len(valid)) == (128, 40), "E2 does not have 128 adverse and 40 valid cases")
    require(not any(rejects(row, check) for row in valid for check in row["checks"]), "E2 rejects a valid control")
    expected = {label: rewrite_cells([row for row in adverse if row["class"] == key])
                for key, label in E2_ROWS.items()}
    expected["All adverse"] = rewrite_cells(adverse)
    compare("E2 (Table 2)", table, expected)
    require(count(adverse, lambda row: rejects(row, "hash_schema")) == 40, "the strict baseline does not reject 40")
    require(count(adverse, lambda row: rejects(row, "replay") and not rejects(row, "stronger_schema")) == 40,
            "replay does not add 40 rejections to the stronger schema")
    require(count(adverse, lambda row: rejects(row, "stronger_schema") and not rejects(row, "replay")) == 0,
            "the stronger schema rejects a case replay accepts")
    missed = [row for row in adverse if not any(rejects(row, check) for check in row["checks"])]
    require(len(missed) == 8 and {row["class"] for row in missed} == {"key-holder-resigning"},
            "the cases that pass every check are not eight key-holder rewrites")
    action = [row for row in adverse if row["family"] == "control"]
    other = [row for row in adverse if row["family"] != "control"]
    replayed = {row["id"] for row in action if rejects(row, "replay")}
    require(len(replayed) == 8 and replayed == {row["id"] for row in action if rejects(row, "hash_schema")},
            "replay does not reject exactly the 8 action histories the strict baseline rejects")
    require((count(other, lambda row: rejects(row, "replay")), len(other)) == (76, 92),
            "replay does not reject 76 of the 92 adverse cases outside action histories")


def pair_cells(rows):
    return [len(rows), *(count(rows, E3_CHECKS[check]) for check in ("r5", "h6", "r6"))]


def check_schema6():
    study = json.loads(SCHEMA6.read_text(encoding="utf-8"))
    archive, pairs = study["archive"], study["pairs"]
    require(not study["issues"] and len(archive) == 44, "E3 has issues or not 44 archived cases")
    require(all(row["current_exit"] == row["pre_fix_exit"] for row in archive), "an archived exit changed")
    require(count(archive, lambda row: row["variant"] == "version-downgrade" and row["current_exit"] == 0) == 4,
            "the four archived downgrades do not all pass")
    require(all(row["v5_replay_exit"] in (0, 1, 2) and row["v6_replay_exit"] in (0, 1, 2) for row in pairs),
            "E3 has execution errors")
    found = {variant: pair_cells([row for row in pairs if row["variant"] == variant])
             for variant in E3_QUOTED if variant != "valid"}
    found["valid"] = pair_cells([row for row in pairs if row["truth"] == "valid"])
    require(sum(cells[0] for cells in found.values()) == len(pairs), "an E3 pair is not counted")
    require(found == E3_QUOTED, f"E3 counts differ from the text: {found}")
    adverse = [row for row in pairs if row["truth"] == "adverse"]
    gains = {f"{k}|{b}": count(adverse, lambda row, k=k, b=b: E3_CHECKS[k](row) and not E3_CHECKS[b](row))
             for k, b in (("r6", "r5"), ("r6", "h6"), ("h6", "r6"))}
    require(gains == {"r6|r5": 8, "r6|h6": 4, "h6|r6": 0}, f"E3 gains differ from the text: {gains}")
    print("E3 (Section 5): 24 matched cases and 44 archived exits match")


def check_release():
    run = subprocess.run([sys.executable, "-I", str(RELEASE)], capture_output=True, text=True, check=True)
    result = json.loads(run.stdout)
    cases = result["cases"]
    require(len(cases) == 7 and all(case["replay_verified"] for case in cases), "not seven replayed reports")
    unsupported = count(cases, lambda case: case["expected"] != "SHIP" and case["gate"] == "SHIP")
    require((unsupported, count(cases, lambda case: case["expected"] != "SHIP")) == (4, 6),
            "the gate alone does not give 4 unsupported SHIP of 6")
    metrics = result["metrics"]
    require(metrics["unsupported_ship"] == [0, 6] and metrics["required_escalation"] == [5, 5],
            "the corroboration policy does not give 0 of 6 and 5 of 5 escalations")
    print("Release example: 7 cases match")


def tables(source):
    """The tabular body of each table environment, by its label."""
    found = {}
    for table in re.findall(r"\\begin\{table\*?\}.*?\\end\{table\*?\}", source, re.DOTALL):
        label = re.search(r"\\label\{([^}]+)\}", table)
        body = re.search(r"\\begin\{tabular\}[^\n]*\n(.*?)\\end\{tabular\}", table, re.DOTALL)
        if label and body:
            found[label.group(1)] = body.group(1)
    return found


def main():
    found = tables(PAPER.read_text(encoding="ascii"))
    require("tab:leaf" in found and "tab:rewrites" in found, f"{PAPER.name} lacks Table 1 or Table 2")
    check_sweep(found["tab:leaf"])
    check_rewrites(found["tab:rewrites"])
    check_schema6()
    check_release()


if __name__ == "__main__":
    main()
