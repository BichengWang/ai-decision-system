import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

import { canonicalForms, checkBin, createBaseline, EMBEDDED_DIGESTS, generalize, loadVectors, mutationTasks, pool, runTask, UsageError, verifierEnvironment } from "../checks/evaluate.mjs";
import { familyOf, sha256 } from "../checks/rewrite-cases.mjs";
import { readRelationDocuments, storedRelationReasons } from "../checks/rewrite-rules.mjs";

const revision = "56cdcd0f6a7c4e5c0cd09e449e39d9abb4811c76";
const families = new Set(["gate", "answer", "jevEvaluation"]);
const read = (file) => fs.readFile(new URL(file, import.meta.url));

function pairOf(row) {
  if (row.error) return "errors";
  const comparator = row.baseline.length > 0 || row.rules.length > 0;
  if (comparator) return row.replay_exit === 0 ? "comparator_only" : "both";
  return row.replay_exit === 0 ? "neither" : "replay_only";
}

function summarize(rows) {
  const count = { edits: 0, baseline_rejects: 0, replay_rejects: 0, baseline_accepts_replay_rejects: 0,
    of_those_rules_reject: 0, replay_only: 0, replay_only_exit_1: 0, replay_only_exit_2: 0,
    comparator_only: 0, comparator_only_by_rule: 0, both: 0, neither: 0, errors: 0, rules: {} };
  for (const row of rows) {
    count[row.pair]++;
    if (row.pair === "errors") continue;
    const baseline = row.baseline.length > 0;
    const replay = row.replay_exit !== 0;
    count.edits++;
    if (baseline) count.baseline_rejects++;
    if (replay) count.replay_rejects++;
    if (replay && !baseline) {
      count.baseline_accepts_replay_rejects++;
      if (row.rules.length) count.of_those_rules_reject++;
      else count[`replay_only_exit_${row.replay_exit}`]++;
    }
    if (row.pair === "comparator_only" && !baseline) count.comparator_only_by_rule++;
    for (const id of row.rules) count.rules[id] = (count.rules[id] ?? 0) + 1;
  }
  return count;
}

const grouped = (rows, key) => Map.groupBy(rows, key);

async function compare(rootArg, binArg) {
  let root;
  try {
    root = await fs.realpath(rootArg);
    const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    if (git("rev-parse", "HEAD") !== revision || git("status", "--porcelain")) throw new Error("wrong revision or dirty checkout");
  } catch {
    throw new UsageError(`expected a clean checkout at ${revision}`);
  }
  const bin = path.resolve(binArg);
  const archived = await read("../results/results.json");
  const { manifests, vectors } = await loadVectors(root);
  const cohort = vectors.filter((vector) => vector.expect === "valid" && families.has(familyOf(vector)));
  await checkBin(cohort, bin);
  const skipped = [];
  const { tasks: all } = await mutationTasks(cohort, skipped, { forms: canonicalForms(vectors), embedded: EMBEDDED_DIGESTS });
  const tasks = all.filter((task) => task.mode !== "stale");
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "ads-edit-comparison-"));
  try {
    // Every imported package must come from the pinned checkout.
    const origins = JSON.parse(execFileSync(path.join(bin, "python"), ["-I", "-c",
      "import json, platform, expgate, jevdecision; print(json.dumps([platform.python_version(), expgate.__file__, jevdecision.__file__]))"], { encoding: "utf8" }));
    for (const file of origins.slice(1)) {
      if (!(await fs.realpath(file)).startsWith(root + path.sep)) throw new UsageError(`${file} is not from the pinned checkout`);
    }
    const inspect = async (task, target, reasons) => {
      if (reasons.length) return { rules: [] };
      try {
        const family = familyOf(task.vector);
        const documents = await readRelationDocuments(family, (name) => fs.readFile(task.vector.isDirectory ? path.join(target, name) : target));
        return { rules: storedRelationReasons(family, documents) };
      } catch (error) {
        return { rules: [], error: error.message };
      }
    };
    const context = { tmp, bin, env: verifierEnvironment(bin, { home: tmp }), baseline: createBaseline(vectors), inspect };
    const results = await pool(tasks, 4, (task, index) => runTask(task, index, context));
    const known = JSON.parse(archived).mutations;
    const issues = [];
    if (JSON.stringify(skipped) !== JSON.stringify(known.skipped)) issues.push("files left out of the sweep differ from the archive's");
    const rows = tasks.map((task, index) => {
      const { code, baseline, inspected } = results[index];
      const row = { vector: `${task.vector.project}/${task.vector.path}`, type: task.vector.type, family: familyOf(task.vector),
        mode: task.mode, field: task.group === null ? task.field : `${task.group}#${task.field}`, baseline, rules: inspected.rules, replay_exit: code };
      const error = inspected.error ?? (code === null ? "no exit code" : task.unsealable ? "unsealable" : null);
      if (error) row.error = error;
      row.pair = pairOf(row);
      if (error) issues.push(`${row.vector} ${row.field}: ${error}`);
      if (task.mode === "control" && row.pair !== "neither") issues.push(`${row.vector}: unedited record rejected`);
      return row;
    });
    const controls = rows.filter((row) => row.mode === "control");
    const edits = rows.filter((row) => row.mode === "resealed");
    const byType = {};
    for (const [type, list] of grouped(edits, (row) => row.type)) {
      byType[type] = summarize(list);
      const archive = known.by_type.find((item) => item.record_type === type && list[0].vector.startsWith(`${item.project}/`)).resealed;
      const { baseline_strict: cross } = archive;
      const replayed = list.filter((row) => row.replay_exit !== null);
      const now = [replayed.length, replayed.filter((row) => row.replay_exit !== 0).length,
        ...[[true, true], [false, true], [true, false], [false, false]].map(([baseline, replay]) =>
          replayed.filter((row) => (row.baseline.length > 0) === baseline && (row.replay_exit !== 0) === replay).length)];
      const then = [archive.mutations, archive.detected, cross.both_reject, cross.only_verifier_rejects, cross.only_baseline_rejects, cross.both_accept];
      if (JSON.stringify(now) !== JSON.stringify(then)) issues.push(`${type}: counts ${now} differ from the archive's ${then}`);
    }
    const fieldsOf = (pair) => Object.fromEntries([...grouped(edits.filter((row) => row.pair === pair && !row.baseline.length), (row) => `${row.type}:${generalize(row.field)}`)]
      .map(([field, list]) => [field, list.length]).sort(([a], [b]) => (a < b ? -1 : 1)));
    const sources = ["compare-edits.mjs", "EDITS_PROTOCOL.md", "../checks/rewrite-rules.mjs", "../checks/evaluate.mjs", "../results/results.json"];
    return { source: { input_commit: revision, node: process.version, python: origins[0], conformance_manifests: manifests,
      files_sha256: Object.fromEntries(await Promise.all(sources.map(async (file) => [file, sha256(await read(file))]))) },
    controls: { runs: controls.length, rejected: controls.filter((row) => row.pair !== "neither").length },
    total: summarize(edits), by_type: byType, replay_only_fields: fieldsOf("replay_only"), comparator_only_fields: fieldsOf("comparator_only"),
    issues, rows: edits.map(({ mode: _mode, family: _family, ...row }) => row) };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

try {
  if (process.argv.length !== 4) throw new UsageError("usage: node compare-edits.mjs PINNED_CHECKOUT VENV/bin");
  const { rows, ...result } = await compare(process.argv[2], process.argv[3]);
  // One edit per line keeps the committed file reviewable.
  process.stdout.write(`${JSON.stringify(result, null, 2).slice(0, -2)},\n  "rows": [\n${rows.map((row) => `    ${JSON.stringify(row)}`).join(",\n")}\n  ]\n}\n`);
  process.exitCode = Number(result.issues.length > 0);
} catch (error) {
  console.error(`compare-edits: ${error.message}`);
  process.exitCode = error instanceof UsageError ? 2 : 1;
}
