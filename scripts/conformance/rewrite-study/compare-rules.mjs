import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

import { createBaseline, loadVectors, strictBaselineReasons, UsageError } from "../checks/evaluate.mjs";
import { artifactDigest, expandStudyCases, familyOf, materialize, sha256 } from "../checks/rewrite-cases.mjs";
import { readRelationDocuments, storedRelationReasons } from "../checks/rewrite-rules.mjs";
import { loadStudyManifest } from "../checks/rewrite-study.mjs";

const revision = "e4ca2fff5fb5aa5cb276c689de4899da0a9c63b3";
const families = new Set(["gate", "answer", "jevEvaluation"]);
const read = (file) => fs.readFile(new URL(file, import.meta.url));

function summarize(rows) {
  const groups = new Map();
  for (const row of rows) {
    for (const keys of [[row.corpus], [row.corpus, row.family], [row.corpus, row.family, row.class]]) {
      const key = JSON.stringify(keys);
      if (!groups.has(key)) groups.set(key, { keys, valid: 0, adverse: 0, comparator_only: 0, replay_only: 0,
        both: 0, neither: 0, errors: 0, valid_comparator_rejected: 0, valid_replay_rejected: 0 });
      const count = groups.get(key);
      count[row.truth]++;
      count[row.pair]++;
      if (row.truth === "valid") {
        if (row.comparator?.outcome === "reject") count.valid_comparator_rejected++;
        if (row.replay?.outcome === "reject") count.valid_replay_rejected++;
      }
    }
  }
  return [...groups.values()];
}

async function compare(rootArg) {
  let root;
  try {
    root = await fs.realpath(rootArg);
    const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    if (git("rev-parse", "HEAD") !== revision || git("status", "--porcelain")) throw new Error("wrong revision or dirty checkout");
  } catch {
    throw new UsageError(`expected a clean checkout at ${revision}`);
  }
  const { manifest, sha256: manifestHash } = await loadStudyManifest(new URL("baseline.json", import.meta.url));
  const archived = await read("results/cases.jsonl");
  const frozen = new Map();
  for (const line of archived.toString("utf8").trimEnd().split("\n")) {
    const row = JSON.parse(line);
    if (frozen.has(row.id)) throw new Error(`duplicate archived case: ${row.id}`);
    frozen.set(row.id, row);
  }
  const { manifests, vectors } = await loadVectors(root);
  const generated = (await expandStudyCases(vectors, manifest)).filter((item) => item.corpus === "generated" && families.has(item.family));
  const controls = vectors.filter((v) => v.expect === "valid" && families.has(familyOf(v))).map((vector) => ({
    id: `conformance/${vector.project}/${vector.path}`, corpus: "conformance", family: familyOf(vector),
    class: "valid", truth: "valid", vector,
  }));
  const expected = [...frozen.values()].filter((r) => r.corpus === "generated" && families.has(r.family));
  const issues = [];
  if (generated.length !== expected.length || new Set(generated.map((r) => r.id)).size !== generated.length ||
      expected.some((r) => !generated.some((c) => c.id === r.id))) issues.push("frozen generated cohort differs");
  const baseline = createBaseline(vectors);
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "ads-rule-comparison-"));
  try {
    const rows = [];
    for (const [index, item] of [...generated, ...controls].entries()) {
      const { id, corpus, family, truth } = item;
      const row = { id, corpus, family, class: item.class, truth };
      try {
        const target = await materialize(item, tmp, index);
        const bytes = async (name) => fs.readFile(item.vector.isDirectory ? path.join(target, name) : target);
        const files = item.candidate ?? new Map(await Promise.all((item.vector.isDirectory ? await fs.readdir(target) : ["."])
          .map(async (name) => [name, await bytes(name)])));
        row.candidate_sha256 = artifactDigest(files);
        const recorded = frozen.get(id);
        if ((recorded && recorded.candidate_sha256 !== row.candidate_sha256) ||
            (corpus === "generated" && (recorded?.candidate_sha256 !== row.candidate_sha256 ||
            recorded.truth !== truth || recorded.family !== family || recorded.class !== item.class))) {
          throw new Error("frozen candidate bytes or labels differ");
        }
        if (recorded?.candidate_sha256 === row.candidate_sha256) {
          row.replay = recorded.checks.replay;
          row.stronger_schema = recorded.checks.stronger_schema;
        } else if (corpus === "conformance") {
          row.replay = { outcome: item.vector.spec.verify.exit_code === 0 ? "accept" : "reject",
            exit_code: item.vector.spec.verify.exit_code, source: "conformance manifest" };
        }
        const replay = row.replay;
        if (!replay || !["accept", "reject"].includes(replay.outcome) || ![0, 1, 2].includes(replay.exit_code) ||
            (replay.exit_code === 0) !== (replay.outcome === "accept")) throw new Error("archived replay error or invalid exit");
        const reasons = await strictBaselineReasons({ ...item.vector, abs: target }, baseline);
        row.hash_schema = { outcome: reasons.length ? "reject" : "accept", reasons };
        if (corpus === "generated" && row.hash_schema.outcome !== recorded.checks.hash_schema.outcome) {
          issues.push(`${id}: hash + schema baseline differs from archive`);
        }
        const rules = reasons.length ? [] : storedRelationReasons(family, await readRelationDocuments(family, bytes));
        row.comparator = { outcome: reasons.length || rules.length ? "reject" : "accept", rules };
        row.pair = row.comparator.outcome === "reject"
          ? replay.outcome === "reject" ? "both" : "comparator_only"
          : replay.outcome === "reject" ? "replay_only" : "neither";
        if (truth === "valid" && row.pair !== "neither") issues.push(`${id}: valid record rejected`);
      } catch (error) {
        row.pair = "errors";
        row.error = error.message;
        issues.push(`${id}: ${error.message}`);
      }
      rows.push(row);
    }
    const sourceFiles = ["compare-rules.mjs", "COMPARATOR_PROTOCOL.md", "../checks/rewrite-rules.mjs",
      "../checks/rewrite-cases.mjs", "../checks/rewrite-study.mjs", "../checks/evaluate.mjs",
      "../checks/conformance.mjs", "../checks/json.mjs", "../checks/canonical.mjs", "../manifest.schema.json", "../package-lock.json"];
    return { source: { input_commit: revision, pre_fix_commit: manifest.baseline, node: process.version,
      replay: "archived exits; no package invocation", manifest_sha256: manifestHash,
      baseline_rows_sha256: sha256(archived), conformance_manifests: manifests,
      files_sha256: Object.fromEntries(await Promise.all(sourceFiles.map(async (file) => [file, sha256(await read(file))]))) },
    summary: summarize(rows), rows, issues };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

try {
  const [root] = process.argv.slice(2);
  if (process.argv.length !== 3) throw new UsageError("usage: node compare-rules.mjs PINNED_CHECKOUT");
  const result = await compare(root);
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  process.exitCode = Number(result.issues.length > 0);
} catch (error) {
  if (error instanceof UsageError) {
    console.error(`compare-rules: ${error.message}`);
    process.exitCode = 2;
  } else {
    process.stdout.write(JSON.stringify({ summary: [], rows: [], issues: [error.message] }, null, 2) + "\n");
    process.exitCode = 1;
  }
}
