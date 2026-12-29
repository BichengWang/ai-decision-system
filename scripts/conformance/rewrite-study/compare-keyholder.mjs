import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { canonicalizeRfc8785 } from "../checks/canonical.mjs";
import { canonicalForms, commandFor, createBaseline, EMBEDDED_DIGESTS, loadVectors, mutationTasks, pool, runTask, runVerifier, strictBaselineReasons, UsageError, verifierEnvironment } from "../checks/evaluate.mjs";
import { decodeUtf8, parseJson, resolvePointer } from "../checks/json.mjs";
import { expandStudyCases, familyOf, readDocument, sha256 } from "../checks/rewrite-cases.mjs";
import { loadStudyManifest, projection, receipt, witness, witnessAnchor } from "../checks/rewrite-study.mjs";

const REVISIONS = { e1: "56cdcd0f6a7c4e5c0cd09e449e39d9abb4811c76", e3: "0b7c825a316435f2d7933558c6489b089960e8e7", floor: "9b68deffefc85844cb298ac31deb101d19a23d25" };
const ENTRY = { "experiment-gate-verify": "expgate.verify", "decision-control": "decisioncontrol.cli", "jev-decision-verify": "jevdecision.verify" };
const PACKAGES = ["experiment-gate", "decision-control", "jev-decision"];
const RESIGNED = new Set(["valid-value", "targeted", "approval-transfer", "omission", "version-downgrade"]);
const SCHEMA6 = ["original", "reexport", "approval-transfer", "approval-chronology", "execution-omitted", "review-note"];
const POLICY_DIGESTS = { control: ["/record/policy_sha256", "/record/external_policy_sha256"] };
const FLOORS = { gate: "3", control: "5" };
const JOBS = 4;
const repo = fileURLToPath(new URL("../../..", import.meta.url));
const read = (file) => fs.readFile(new URL(file, import.meta.url));
const variantOf = (item) => item.id.split("/").at(-1);
const rejects = (check) => check.outcome === "reject";
const { derive: reviewTarget } = EMBEDDED_DIGESTS["decision-control"].find(({ value }) => value === "/record/review/decision_sha256");

/** A clean clone at a pinned revision and a bin directory whose commands import its packages only. */
async function checkout(name, tmp, python) {
  const root = path.join(tmp, name);
  execFileSync("git", ["clone", "-q", "--shared", "--no-checkout", repo, root]);
  execFileSync("git", ["-C", root, "checkout", "-q", "--detach", REVISIONS[name]]);
  const bin = path.join(tmp, `${name}-bin`);
  await fs.mkdir(bin);
  const paths = JSON.stringify(PACKAGES.map((project) => path.join(root, "ai-workflows", project)));
  for (const [command, module] of Object.entries(ENTRY)) {
    await fs.writeFile(path.join(bin, command), `#!${python} -IB\nimport sys\nsys.path[:0] = ${paths}\nfrom ${module} import main\nraise SystemExit(main())\n`, { mode: 0o755 });
  }
  return { root, bin, env: verifierEnvironment(bin, { home: tmp }) };
}

const count = (rows, keyOf, fields) => {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, Object.fromEntries(["cases", ...fields].map((field) => [field, 0])));
    const group = groups.get(key);
    group.cases++;
    for (const field of fields) if (row[field] === true) group[field]++;
  }
  return Object.fromEntries([...groups].sort(([a], [b]) => (a < b ? -1 : 1)));
};

function resignedE2(archived) {
  const rows = archived.filter((row) => row.corpus === "generated" && RESIGNED.has(row.class)).map(({ id, family, class: kind, checks }) => {
    const row = { id, family, class: kind, hash_schema: rejects(checks.hash_schema), replay: rejects(checks.replay), receipt: rejects(checks.receipt), witness: rejects(checks.witness) };
    row.none = !(row.hash_schema || row.replay || row.receipt || row.witness);
    row.only_receipt_or_witness = !row.hash_schema && !row.replay && (row.receipt || row.witness);
    return row;
  });
  return { by_class: count(rows, (row) => row.class, ["hash_schema", "replay", "receipt", "witness", "only_receipt_or_witness", "none"]), rows };
}

async function everyField(place, tmp, manifest, issues) {
  const archive = JSON.parse(await read("../results/results.json")).mutations;
  const { vectors } = await loadVectors(place.root);
  const valid = vectors.filter((vector) => vector.expect === "valid");
  const { tasks: all } = await mutationTasks(valid, [], { forms: canonicalForms(vectors), embedded: EMBEDDED_DIGESTS });
  const tasks = all.filter((task) => task.mode === "resealed");
  const { cutoff, generatedFields: fields } = manifest.witnesses;
  const references = new Map();
  for (const vector of valid) {
    const family = familyOf(vector);
    const template = manifest.templates[family];
    const primary = vector.isDirectory ? path.join(vector.abs, template.primary) : vector.abs;
    const document = parseJson(decodeUtf8(await fs.readFile(primary)));
    const has = (pointer) => { try { return resolvePointer(document, pointer) !== undefined; } catch { return false; } };
    const wide = [...template.receipt, ...(POLICY_DIGESTS[family] ?? []).filter(has)];
    references.set(vector, { family, template, wide,
      receipt: canonicalizeRfc8785(projection(document, template.receipt)), wideReceipt: canonicalizeRfc8785(projection(document, wide)),
      witness: template.witness ? witnessAnchor(resolvePointer(document, template.witness), fields, cutoff) : null });
  }
  const inspect = async (task, target) => {
    const known = references.get(task.vector);
    let candidate;
    try {
      candidate = { document: parseJson(decodeUtf8(await fs.readFile(task.vector.isDirectory ? path.join(target, known.template.primary) : target))) };
    } catch (error) {
      candidate = { invalid: { outcome: "reject", reason: error.message } };
    }
    return { receipt: rejects(receipt(known.receipt, candidate, known.template.receipt)), policy_receipt: rejects(receipt(known.wideReceipt, candidate, known.wide)),
      witness: known.witness ? rejects(witness(known.witness, candidate, known.template.witness, fields, cutoff)) : null };
  };
  const context = { tmp, bin: place.bin, env: place.env, baseline: createBaseline(vectors), inspect };
  const results = await pool(tasks, JOBS, (task, index) => runTask(task, index, context));
  const rows = tasks.map((task, index) => {
    const { code, crashed, baseline, inspected } = results[index];
    if (code === null || crashed || task.unsealable) issues.push(`${task.vector.path} ${task.field}: no usable verifier exit`);
    const row = { vector: `${task.vector.project}/${task.vector.path}`, project: task.vector.project, type: task.vector.type, family: familyOf(task.vector),
      field: task.group === null ? task.field : `${task.group}#${task.field}`, hash_schema: baseline.length > 0, replay: code !== 0, ...inspected };
    row.local = row.hash_schema || row.replay;
    row.passes_local = !row.local;
    row.passes_local_receipt = !row.local && row.receipt;
    row.passes_local_policy_receipt = !row.local && row.policy_receipt;
    row.passes_local_witness = !row.local && row.witness === true;
    row.none = !(row.local || row.receipt || row.witness);
    row.none_with_policy_receipt = !(row.local || row.policy_receipt || row.witness);
    return row;
  });
  for (const known of archive.by_type) {
    const mine = rows.filter((row) => row.project === known.project && row.type === known.record_type);
    const cross = known.resealed.baseline_strict;
    const now = [mine.length, mine.filter((row) => row.hash_schema).length, mine.filter((row) => row.replay).length, mine.filter((row) => row.passes_local).length];
    const then = [cross.edits, cross.baseline_rejects, cross.verifier_rejects, cross.both_accept];
    if (JSON.stringify(now) !== JSON.stringify(then)) issues.push(`B ${known.project} ${known.record_type}: ${now} differ from the archive's ${then}`);
  }
  const summary = ["hash_schema", "replay", "receipt", "policy_receipt", "witness", "passes_local", "passes_local_receipt", "passes_local_policy_receipt", "passes_local_witness", "none", "none_with_policy_receipt"];
  return { total: count(rows, () => "all", summary).all, by_family: count(rows, (row) => row.family, summary),
    passes_local: rows.filter((row) => row.passes_local).map(({ vector, type, field, receipt: narrow, policy_receipt: wide, witness: seen }) => ({ vector, type, field, receipt: narrow, policy_receipt: wide, witness: seen })) };
}

const digest = (document) => sha256(canonicalizeRfc8785(document));

function schema6(files, pretty) {
  const { record } = readDocument(files, ".");
  record.schema_version = 6;
  if (record.review) record.review.decision_sha256 = digest(reviewTarget({ record }));
  const envelope = { record, sha256: digest(record) };
  return { envelope, bytes: Buffer.from(`${pretty ? JSON.stringify(envelope, null, 2) : canonicalizeRfc8785(envelope)}\n`) };
}

async function recomputedBinding(place, tmp, manifest, issues) {
  const { vectors } = await loadVectors(place.root);
  const vector = vectors.find(({ project, path: fixture }) => project === "decision-control" && fixture === "valid/record-v6-review-approved-executed.json");
  const baseline = createBaseline(vectors);
  const cases = (await expandStudyCases(vectors, manifest)).filter((item) => item.corpus === "generated" && item.family === "control" && SCHEMA6.includes(variantOf(item)));
  if (cases.length !== 24) throw new Error("unexpected schema 6 cohort size");
  const { cutoff, generatedFields: fields } = manifest.witnesses;
  const pointers = manifest.templates.control.receipt;
  const rows = await pool(cases, JOBS, async (item, index) => {
    const { bytes, envelope } = schema6(item.candidate, variantOf(item) === "reexport");
    const { envelope: reference } = schema6(item.reference, false);
    const file = path.join(tmp, `schema6-${index}.json`);
    await fs.writeFile(file, bytes);
    const reasons = await strictBaselineReasons({ ...vector, abs: file }, baseline);
    const { code, crashed } = await runVerifier(commandFor(vector, file, place.bin), { env: place.env, cwd: tmp });
    if (crashed || ![0, 1, 2].includes(code)) issues.push(`C ${item.id}: no usable verifier exit`);
    const row = { id: item.id, variant: variantOf(item), truth: item.truth, sha256: sha256(bytes), hash_schema: reasons.length > 0, replay_exit: code, replay: code !== 0,
      receipt: rejects(receipt(canonicalizeRfc8785(projection(reference, pointers)), { document: envelope }, pointers)),
      witness: rejects(witness(witnessAnchor(reference.record, fields, cutoff), { document: envelope }, "/record", fields, cutoff)) };
    row.none = !(row.hash_schema || row.replay || row.receipt || row.witness);
    if (item.truth === "valid" && !row.none) issues.push(`C ${item.id}: valid record rejected`);
    return row;
  });
  return { by_variant: count(rows, (row) => row.variant, ["hash_schema", "replay", "receipt", "witness", "none"]), rows };
}

async function versionFloor(place, tmp, manifest, archived, issues) {
  const { vectors } = await loadVectors(place.root);
  const cases = (await expandStudyCases(vectors, manifest)).filter((item) => item.corpus === "generated" && FLOORS[item.family]);
  if (cases.length !== 80) throw new Error("unexpected version-floor cohort size");
  const known = new Map(archived.map((row) => [row.id, row]));
  const rows = await pool(cases, JOBS, async (item, index) => {
    const file = path.join(tmp, `floor-${index}.json`);
    const bytes = item.candidate.get(".");
    await fs.writeFile(file, bytes);
    const recorded = known.get(item.id);
    const run = async (...extra) => (await runVerifier([...commandFor(item.vector, file, place.bin), ...extra], { env: place.env, cwd: tmp })).code;
    const row = { id: item.id, family: item.family, class: item.class, truth: item.truth, archived_exit: recorded.checks.replay.exit_code,
      exit: await run(), floor_exit: await run("--min-schema-version", FLOORS[item.family]) };
    if (recorded.candidate_sha256 !== sha256(bytes)) issues.push(`D ${item.id}: bytes differ from E2`);
    if (row.exit !== row.archived_exit) issues.push(`D ${item.id}: exit ${row.exit} without a floor, ${row.archived_exit} in E2`);
    row.rejected = row.exit !== 0;
    row.rejected_with_floor = row.floor_exit !== 0;
    row.changed = row.exit !== row.floor_exit;
    return row;
  });
  return { by_class: count(rows, (row) => `${row.family}/${row.class}`, ["rejected", "rejected_with_floor", "changed"]), rows };
}

async function main(python) {
  const tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "ads-keyholder-")));
  try {
    const issues = [];
    const version = execFileSync(python, ["-IBc", "import platform; print(platform.python_version())"], { encoding: "utf8" }).trim();
    const places = {};
    for (const name of Object.keys(REVISIONS)) places[name] = await checkout(name, tmp, python);
    const { manifest, sha256: manifestHash } = await loadStudyManifest(new URL("baseline.json", import.meta.url));
    const cases = await read("results/cases.jsonl");
    const archived = cases.toString("utf8").trimEnd().split("\n").map((line) => JSON.parse(line));
    const parts = {
      a_resigned_e2: resignedE2(archived),
      b_every_field: await everyField(places.e1, tmp, manifest, issues),
      c_schema6_recomputed: await recomputedBinding(places.e3, tmp, manifest, issues),
      d_version_floor: await versionFloor(places.floor, tmp, manifest, archived, issues),
    };
    const sources = ["compare-keyholder.mjs", "KEYHOLDER_PROTOCOL.md", "../checks/rewrite-study.mjs", "../checks/evaluate.mjs", "../results/results.json"];
    return { source: { revisions: REVISIONS, node: process.version, python: version, manifest_sha256: manifestHash, baseline_rows_sha256: sha256(cases),
      files_sha256: Object.fromEntries(await Promise.all(sources.map(async (file) => [file, sha256(await read(file))]))) }, issues, ...parts };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

// Rows go one per line, which keeps the committed file reviewable.
function render(value, depth = 0) {
  if (Array.isArray(value) && value.length && typeof value[0] === "object") return `[\n${value.map((row) => `${"  ".repeat(depth + 1)}${JSON.stringify(row)}`).join(",\n")}\n${"  ".repeat(depth)}]`;
  if (value === null || typeof value !== "object" || Array.isArray(value)) return JSON.stringify(value);
  const pad = "  ".repeat(depth + 1);
  return `{\n${Object.entries(value).map(([key, member]) => `${pad}${JSON.stringify(key)}: ${render(member, depth + 1)}`).join(",\n")}\n${"  ".repeat(depth)}}`;
}

try {
  if (process.argv.length !== 3) throw new UsageError("usage: node compare-keyholder.mjs PYTHON");
  const python = execFileSync(process.argv[2], ["-IBc", "import sys; print(sys.executable)"], { encoding: "utf8" }).trim();
  const result = await main(python);
  process.stdout.write(`${render(result)}\n`);
  process.exitCode = Number(result.issues.length > 0);
} catch (error) {
  console.error(`compare-keyholder: ${error.message}`);
  process.exitCode = error instanceof UsageError ? 2 : 1;
}
