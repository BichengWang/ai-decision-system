import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

import { canonicalizeRfc8785 } from "../checks/canonical.mjs";
import { createBaseline, EMBEDDED_DIGESTS, loadVectors, pool, runVerifier, strictBaselineReasons, verifierEnvironment } from "../checks/evaluate.mjs";
import { expandStudyCases, readDocument, sha256 } from "../checks/rewrite-cases.mjs";
import { loadStudyManifest } from "../checks/rewrite-study.mjs";

const revision = "0b7c825a316435f2d7933558c6489b089960e8e7";
const paired = new Set(["original", "reexport", "approval-chronology", "approval-transfer", "execution-omitted", "review-note"]);
const { derive: reviewTarget } = EMBEDDED_DIGESTS["decision-control"].find(({ value }) => value === "/record/review/decision_sha256");
const digest = (document) => sha256(canonicalizeRfc8785(document));
const read = (file) => fs.readFile(new URL(file, import.meta.url));
const variantOf = (item) => item.id.split("/").at(-1);
const indexOf = (item) => item.id.split("/")[2];

function schema6Bytes(item, binding) {
  const { record } = readDocument(item.candidate, ".");
  record.schema_version = 6;
  record.review.decision_sha256 = binding;
  const envelope = { record, sha256: digest(record) };
  const text = variantOf(item) === "reexport" ? JSON.stringify(envelope, null, 2) : canonicalizeRfc8785(envelope);
  return Buffer.from(text + "\n");
}

async function compare(rootArg, binArg) {
  const root = await fs.realpath(rootArg);
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  if (git("rev-parse", "HEAD") !== revision || git("status", "--porcelain")) {
    throw new Error(`expected a clean checkout at ${revision}`);
  }
  const bin = path.resolve(binArg);
  const python = path.join(bin, "python");
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "ads-schema6-replay-"));
  try {
    const env = verifierEnvironment(bin, { home: tmp });
    const inspect = "import json, platform; from pathlib import Path; import decisioncontrol.cli as cli; print(json.dumps([platform.python_version(), str(Path(cli.__file__).resolve())]))";
    const [version, module] = JSON.parse(execFileSync(python, ["-IB", "-c", inspect], { env, encoding: "utf8" }));
    if (module !== path.join(root, "ai-workflows/decision-control/decisioncontrol/cli.py")) {
      throw new Error("Python must import Decision Control from the pinned checkout");
    }
    const entry = "from decisioncontrol.cli import main; raise SystemExit(main())";
    async function replay(file) {
      const { code, crashed } = await runVerifier([python, "-IB", "-c", entry, "replay", "--record", file], { env, cwd: tmp });
      return !crashed && [0, 1, 2].includes(code) ? code : null;
    }

    const { manifest, sha256: manifestHash } = await loadStudyManifest(new URL("baseline.json", import.meta.url));
    const { vectors } = await loadVectors(root);
    const cases = (await expandStudyCases(vectors, manifest)).filter(({ corpus, family }) => corpus === "generated" && family === "control");
    const archived = await read("results/cases.jsonl");
    const frozen = new Map(archived.toString("utf8").trimEnd().split("\n").map((line) => {
      const row = JSON.parse(line);
      return [row.id, row];
    }));
    const matches = cases.filter((item) => paired.has(variantOf(item)));
    if (cases.length !== 44 || matches.length !== 24) throw new Error("unexpected frozen or matched cohort size");
    const bindings = new Map(cases.filter((item) => variantOf(item) === "original").map((item) => [
      indexOf(item), digest(reviewTarget(readDocument(item.candidate, "."))),
    ]));
    const v6Vector = vectors.find(({ project, path: fixture }) => project === "decision-control" && fixture === "valid/record-v6-review-approved-executed.json");
    const schemaBaseline = createBaseline(vectors);
    const measurements = await pool(cases, 8, async (item, index) => {
      const { id, truth } = item;
      const recorded = frozen.get(id);
      const variant = variantOf(item);
      const bytes = item.candidate.get(".");
      const candidateHash = sha256(bytes);
      if (recorded?.candidate_sha256 !== candidateHash || recorded.truth !== truth) {
        throw new Error(`frozen case bytes or label differ: ${id}`);
      }
      const legacyFile = path.join(tmp, `${index}-legacy.json`);
      await fs.writeFile(legacyFile, bytes);
      const before = recorded.checks.replay.exit_code;
      const current = await replay(legacyFile);
      const archive = { id, variant, truth, sha256: candidateHash, pre_fix_exit: before, current_exit: current };
      if (!paired.has(variant)) return { archive };

      const currentBytes = schema6Bytes(item, bindings.get(indexOf(item)));
      const v6File = path.join(tmp, `${index}-v6.json`);
      await fs.writeFile(v6File, currentBytes);
      const [reasons, v6] = await Promise.all([strictBaselineReasons({ ...v6Vector, abs: v6File }, schemaBaseline), replay(v6File)]);
      const pair = { id, variant, truth, v5_sha256: candidateHash, v6_sha256: sha256(currentBytes),
        v5_replay_exit: current, v6_hash_schema_reasons: reasons, v6_replay_exit: v6 };
      return { archive, pair };
    });
    const archive = measurements.map((row) => row.archive);
    const pairs = measurements.flatMap((row) => row.pair ? [row.pair] : []);
    const issues = [
      ...archive.filter((row) => row.current_exit === null || row.pre_fix_exit !== row.current_exit)
        .map((row) => `archived replay differs: ${row.id}`),
      ...pairs.filter((row) => row.v6_replay_exit === null || (row.truth === "valid" &&
        (row.v5_replay_exit !== 0 || row.v6_replay_exit !== 0 || row.v6_hash_schema_reasons.length > 0)))
        .map((row) => `schema 6 run or valid control failed: ${row.id}`),
    ];
    return {
      source: { verifier_commit: revision, pre_fix_commit: manifest.baseline, python: version, node: process.version,
        protocol_sha256: sha256(await read("POST_FIX_PROTOCOL.md")), manifest_sha256: manifestHash,
        baseline_rows_sha256: sha256(archived) },
      archive, pairs, issues,
    };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

try {
  const [root, bin] = process.argv.slice(2);
  if (process.argv.length !== 4) throw new Error("usage: node compare-schema6.mjs PINNED_CHECKOUT VENV/bin");
  const result = await compare(root, bin);
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  process.exitCode = Number(result.issues.length > 0);
} catch (error) {
  console.error(`compare-schema6: ${error.message}`);
  process.exitCode = 2;
}
