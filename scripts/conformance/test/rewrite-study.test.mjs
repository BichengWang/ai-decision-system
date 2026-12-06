import assert from "node:assert/strict";
import { before, test } from "node:test";
import { fileURLToPath } from "node:url";

import { loadVectors } from "../checks/evaluate.mjs";
import { artifactDigest, expandCases, expandStudyCases, hashCase, readDocument } from "../checks/rewrite-cases.mjs";
import { summarize } from "../checks/rewrite-report.mjs";
import { claimedSchemaVersion, loadStudyManifest, witnessAnchor } from "../checks/rewrite-study.mjs";
import { rawNumber } from "../checks/json.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const manifestFile = fileURLToPath(new URL("../rewrite-study/baseline.json", import.meta.url));
let cases;
let vectors;
let manifest;
before(async () => {
  ({ vectors } = await loadVectors(root));
  ({ manifest } = await loadStudyManifest(manifestFile));
  cases = new Map((await expandStudyCases(vectors, manifest)).map((item) => [item.id, item]));
});

test("appended vectors leave the derived cases stable while a full run checks the frozen count", async () => {
  const expanded = [...vectors, { ...vectors[0], path: "unrelated-fixture.json" }];
  assert.deepEqual((await expandStudyCases(expanded, manifest)).map(({ id }) => id), [...cases.keys()]);
  const wrongCount = { ...manifest, expectedCounts: { ...manifest.expectedCounts, conformance: expanded.length + 1 } };
  await assert.rejects(expandCases(expanded, wrongCount), /unexpected conformance corpus size/);
});

test("claimed versions are read from the record family and conflicting claims remain unknown", () => {
  assert.equal(claimedSchemaVersion("control", { record: { schema_version: 6 } }), 6);
  assert.equal(claimedSchemaVersion("policyEvaluation", { report: { schema_version: 3 } }), 3);
  assert.equal(claimedSchemaVersion("answer", { schema_version: "2" }), null);
  assert.equal(claimedSchemaVersion("gate", undefined), null);
  assert.equal(claimedSchemaVersion("jevEvaluation", { schema_version: 2 }, { schema_version: 2 }), 2);
  assert.equal(claimedSchemaVersion("jevEvaluation", { schema_version: 2 }, { schema_version: 3 }), null);
  assert.equal(claimedSchemaVersion("jevEvaluation", { schema_version: 2 }), null);
});

test("downgrade provenance pairs the seed hash with the seed fixture and names the target schema", async () => {
  const original = await hashCase(cases.get("generated/gate/1/original"));
  const downgrade = await hashCase(cases.get("generated/gate/1/version-downgrade"));
  assert.equal(downgrade.source_fixture, "experiment-gate/valid/decision-v3-ship.json");
  assert.equal(downgrade.seed_source_sha256, original.seed_source_sha256);
  assert.deepEqual(downgrade.validation_schemas, { ".": "expgate/schema/decision.v2.json" });
});

test("the eight original controls retain their frozen artifact hashes", async () => {
  const controls = [...cases.values()].filter(({ corpus }) => corpus === "development");
  assert.equal(controls.length, 8);
  for (const control of controls) {
    assert.equal((await hashCase(control)).candidate_sha256, control.parity.sha256, control.id);
  }
});

test("generated Jev re-exports change bytes without changing number lexemes", async () => {
  const prefix = "generated/jevEvaluation/1/";
  const original = cases.get(prefix + "original");
  const reexport = cases.get(prefix + "reexport");
  const options = { number: rawNumber };
  const source = readDocument(original.candidate, "evaluation.json", options);
  const copy = readDocument(reexport.candidate, "evaluation.json", options);
  assert.equal(copy.requirements[0].limit.text, "0.0");
  assert.deepEqual(copy, source);
  assert.notEqual(artifactDigest(original.candidate), artifactDigest(reexport.candidate));
});

test("the matched digest and key-holder cases use the same candidate bytes", () => {
  const prefix = "generated/gate/1/";
  const stale = cases.get(prefix + "stale-digest");
  const resealed = cases.get(prefix + "recomputed-digest");
  const resigned = cases.get(prefix + "resigned");
  const parse = (item) => readDocument(item.candidate, ".");
  assert.deepEqual(parse(stale).input, parse(resealed).input);
  assert.notEqual(parse(stale).input_sha256, parse(resealed).input_sha256);
  assert.deepEqual(resealed.candidate, resigned.candidate);
  assert.equal(resigned.resign, true);
  assert.equal(resealed.resign, false);
});

test("the approval transfer compares to a pending history for the same decision ID", () => {
  const item = cases.get("generated/control/1/approval-transfer");
  const original = readDocument(item.reference, ".").record;
  const altered = readDocument(item.candidate, ".").record;
  assert.equal(original.id, altered.id);
  assert.equal(original.ticket.id, altered.ticket.id);
  assert.equal(original.status, "PENDING_REVIEW");
  assert.equal(altered.status, "EXECUTED");
  assert.equal(original.review, null);
});

test("witness anchors distinguish timestamp changes, identity changes and missing events", () => {
  const item = cases.get("generated/control/1/approval-chronology");
  const original = readDocument(item.reference, ".").record;
  const altered = readDocument(item.candidate, ".").record;
  const anchor = (record, fields) => witnessAnchor(record, fields, "2026-01-15T09:15:00Z");
  assert.deepEqual(anchor(original, ["event"]), anchor(altered, ["event"]));
  assert.notDeepEqual(anchor(original, ["event", "at"]), anchor(altered, ["event", "at"]));
  assert.notDeepEqual(anchor(original, ["event"]), anchor({ ...original, id: "different" }, ["event"]));
  assert.equal(anchor({ ...original, events: original.events.slice(0, -1) }, ["event"]).length, 2);
});

test("aggregate counts distinguish false rejections, out-of-scope cases and execution errors", () => {
  const row = (truth, replay, witness) => ({
    corpus: "generated", family: "gate", class: "example", schema_version: 3, truth,
    checks: { replay: { outcome: replay }, witness: { outcome: witness } },
  });
  const [count] = summarize([
    row("adverse", "accept", "out-of-scope"),
    row("adverse", "reject", "out-of-scope"),
    row("adverse", "error", "out-of-scope"),
    row("valid", "reject", "out-of-scope"),
  ]);
  assert.equal(count.accepted_by_all, 1);
  assert.deepEqual(count.checks.replay, {
    adverse_detected: 1, adverse_applicable: 2, valid_rejected: 1, valid_applicable: 1, errors: 1, out_of_scope: 0,
  });
  assert.equal(count.checks.witness.out_of_scope, 4);
});
