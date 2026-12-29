import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { fileURLToPath } from "node:url";

import { createBaseline, loadVectors, strictBaselineReasons } from "../checks/evaluate.mjs";
import { familyOf } from "../checks/rewrite-cases.mjs";
import { readRelationDocuments, storedRelationReasons, STORED_RELATION_RULES } from "../checks/rewrite-rules.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const families = new Set(["gate", "answer", "jevEvaluation"]);
let vectors;
const valid = new Map();
before(async () => {
  ({ vectors } = await loadVectors(root));
  for (const v of vectors.filter((v) => v.expect === "valid" && families.has(familyOf(v)))) {
    const family = familyOf(v);
    const documents = await readRelationDocuments(family, (name) => fs.readFile(v.isDirectory ? path.join(v.abs, name) : v.abs));
    valid.set(`${family}/${v.path}`, { vector: v, family, documents });
  }
});

test("every valid gate, answer and Jev evaluation vector passes every applicable rule", () => {
  assert.deepEqual(new Set([...valid.values()].map((v) => v.family)), families);
  for (const [name, { family, documents }] of valid) {
    for (const rule of STORED_RELATION_RULES.filter((r) => r.family === family)) {
      assert.equal(rule.check(documents), true, `${name}: ${rule.id}`);
    }
    assert.deepEqual(storedRelationReasons(family, documents), [], name);
  }
});

// Each edit starts from a VALID conformance vector. No study expansion or E2 candidates.
const gate = "gate/valid/decision-v3-ship.json";
const answer = "answer/valid/answer-v2-jev.json";
const evaluation = "jevEvaluation/valid/evaluation-replay-gated";
const violations = {
  G1: [gate, (d) => { d.record.experiment = "different experiment"; }],
  G2: [gate, (d) => { d.record.metrics[0].role = "guardrail"; }],
  G3: [gate, (d) => { d.record.input.arms.control.metrics.conversion.successes = 1000000; }],
  G4: [gate, (d) => { d.record.sample_ratio.pass = false; }],
  G5: [gate, (d) => { d.record.metrics[0].improvement_bounds = [1, 0]; }],
  G6: [gate, (d) => { d.record.decision = "INVALID"; }],
  G7: [gate, (d) => { d.record.reasons = ["primary metric degraded"]; }],
  A1: [answer, (d) => { d.record.id = "different response"; }],
  A2: [answer, (d) => { delete d.record.answers.refund; }],
  A3: [answer, (d) => { d.record.answers.department.choice = "unlisted"; }],
  A4: [answer, (d) => { d.record.answers.frustration.level = "unlisted"; }],
  A5: [answer, (d) => { d.record.answers.refund.probability = 0.2; }],
  E1: [evaluation, (d) => { d.record.source = "live"; }],
  E2: [evaluation, (d) => { d.cases[0].id = d.cases[1].id; }],
  E3: [evaluation, (d) => { d.record.cases = 100; }],
  E4: [evaluation, (d) => { d.cases[0].questions.refund.correct = false; }],
  E5: [evaluation, (d) => { d.record.requirements[0].value = 0.5; }],
  E6: [evaluation, (d) => { d.record.requirements[0].pass = false; }],
  E7: [evaluation, (d) => { d.record.status = "FAIL"; }],
  E8: ["jevEvaluation/valid/evaluation-calibration-applied", (d) => {
    d.calibration.questions.refund.map.x[1] = d.calibration.questions.refund.map.x[0];
  }],
};

test("the violation table covers the complete numbered rule set", () => {
  assert.deepEqual(Object.keys(violations), STORED_RELATION_RULES.map((r) => r.id));
});
for (const [id, [fixture, edit]] of Object.entries(violations)) {
  test(`${id} rejects a hand-edited valid vector`, () => {
    const source = valid.get(fixture);
    assert.ok(source, fixture);
    const documents = structuredClone(source.documents);
    edit(documents);
    assert.equal(STORED_RELATION_RULES.find((r) => r.id === id).check(documents), false);
    assert.ok(storedRelationReasons(source.family, documents).includes(id));
  });
}

test("G5 ties a guardrail's status to its stored bounds and margin", () => {
  const g5 = STORED_RELATION_RULES.find((r) => r.id === "G5");
  const statuses = [
    [{}, "NON_INFERIOR"],
    [{ diff: 3, improvement: -3, improvement_bounds: [-4, -2.5] }, "BREACH"],
    [{ diff: 1, improvement: -1, improvement_bounds: [-3, 1] }, "INCONCLUSIVE"],
    [{ se: 0 }, "INCONCLUSIVE"],
  ];
  for (const [edit, expected] of statuses) {
    for (const status of ["BREACH", "NON_INFERIOR", "INCONCLUSIVE"]) {
      const d = structuredClone(valid.get(gate).documents);
      Object.assign(d.record.metrics.find((m) => m.metric === "latency_ms"), edit, { status });
      assert.equal(g5.check(d), status === expected, `${JSON.stringify(edit)} ${status}`);
    }
  }
});

test("unbound metric and question names reject without becoming execution errors", () => {
  const g = structuredClone(valid.get(gate).documents);
  g.record.metrics[0].metric = "unlisted";
  assert.ok(storedRelationReasons("gate", g).includes("G2"));
  const a = structuredClone(valid.get(answer).documents);
  a.record.answers.unlisted = a.record.answers.department;
  assert.ok(storedRelationReasons("answer", a).includes("A2"));
  assert.ok(storedRelationReasons("answer", a).includes("A3"));
});

test("replay recomputes an edited MDE that passes hash + schema and all stored relations", async () => {
  const source = valid.get(gate);
  const documents = structuredClone(source.documents);
  documents.record.metrics[0].mde = 0.123456;
  assert.notEqual(documents.record.metrics[0].mde, source.documents.record.metrics[0].mde);
  assert.deepEqual(storedRelationReasons("gate", documents), []);
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "ads-rule-test-"));
  try {
    const file = path.join(tmp, "hand-edited.json");
    await fs.writeFile(file, JSON.stringify(documents.record));
    assert.deepEqual(await strictBaselineReasons({ ...source.vector, abs: file }, createBaseline(vectors)), []);
    // Use the real offline verifier only on the valid conformance vector and this hand edit.
    const script = `
import json, sys
sys.path.insert(0, sys.argv[1])
from expgate.verify import load_record, verify_record
with open(sys.argv[2]) as f:
    assert verify_record(load_record(f.read())) == []
with open(sys.argv[3]) as f:
    assert verify_record(load_record(f.read())) == ["metrics"]
`;
    execFileSync("python3", ["-IB", "-c", script, path.join(root, "ai-workflows/experiment-gate"), source.vector.abs, file],
      { cwd: tmp, timeout: 30_000, stdio: "pipe" });
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});
