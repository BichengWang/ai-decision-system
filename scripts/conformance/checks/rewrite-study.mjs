import { execFileSync } from "node:child_process";
import { createHmac, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { canonicalizeRfc8785 } from "./canonical.mjs";
import { newAjv } from "./conformance.mjs";
import {
  createBaseline, loadVectors, pool, runVerifier, strictBaselineReasons, UsageError, verifierEnvironment,
} from "./evaluate.mjs";
import { decodeUtf8, parseJson, resolvePointer } from "./json.mjs";
import { expandCases, hashCase, materialize, readDocument, sha256 } from "./rewrite-cases.mjs";
import { summarize, renderStudy } from "./rewrite-report.mjs";

const SOURCE_DIR = fileURLToPath(new URL("..", import.meta.url));
const ENTRY_POINTS = {
  "experiment-gate-verify": ["experiment-gate", "expgate.verify"],
  "decision-control": ["decision-control", "decisioncontrol.cli"],
  "jev-decision-verify": ["jev-decision", "jevdecision.verify"],
};
const CALL_ENTRY_POINT = "import sys; from importlib import import_module; raise SystemExit(import_module(sys.argv.pop(1)).main())";
const TOOLS = ["opa", "cedar", "cosign"];
const SOURCE_FILES = [
  "evaluate.mjs", "checks/rewrite-study.mjs", "checks/rewrite-cases.mjs", "checks/rewrite-report.mjs",
  "checks/evaluate.mjs", "checks/conformance.mjs", "checks/json.mjs", "checks/canonical.mjs",
  "manifest.schema.json", "package-lock.json",
];

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
const isOnPath = async (name, env) => (await Promise.all(
  env.PATH.split(path.delimiter).map((dir) => fs.access(path.join(dir, name), fs.constants.X_OK).then(() => true, () => false)),
)).some(Boolean);
const accept = () => ({ outcome: "accept" });
const reject = (reason) => ({ outcome: "reject", reason });
const inapplicable = () => ({ outcome: "out-of-scope" });

export async function loadStudyManifest(file) {
  const bytes = await fs.readFile(file);
  const manifest = parseJson(decodeUtf8(bytes));
  if (manifest?.version !== 1 || !/^[0-9a-f]{40}$/.test(manifest.baseline ?? "") ||
      !manifest.templates || !manifest.overlays || !manifest.expectedCounts ||
      typeof manifest.fixtureKey !== "string" || !manifest.witnesses ||
      !Array.isArray(manifest.indices) || !Array.isArray(manifest.probabilities) ||
      manifest.indices.length !== manifest.probabilities.length || !Array.isArray(manifest.development)) {
    throw new UsageError("invalid decision record rewrite study manifest");
  }
  return { manifest, sha256: sha256(bytes) };
}

async function verifierRuntime(root, bin, env) {
  for (const tool of TOOLS) {
    if (await isOnPath(tool, env)) throw new UsageError(`pre-fix run requires ${tool} absent from the verifier PATH`);
  }
  const executable = path.join(bin, "python");
  const inspect = `
from importlib import import_module
from pathlib import Path
import json, platform, sys
print(json.dumps([platform.python_version(), *[str(Path(import_module(name).__file__).resolve()) for name in sys.argv[1:]]]))
`;
  const entries = Object.values(ENTRY_POINTS);
  const [version, ...files] = JSON.parse(execFileSync(executable, [
    "-IB", "-c", inspect, ...entries.map(([, module]) => module),
  ], { env, encoding: "utf8" }));
  const expected = entries.map(([project, module]) => path.join(root, "ai-workflows", project, module.replaceAll(".", "/") + ".py"));
  if (expected.length !== files.length || files.some((file, i) => file !== expected[i])) {
    throw new UsageError("--bin must import the verifier modules from the pinned --root checkout");
  }
  return { executable, version };
}

async function replay(item, target, { runtime, tmp, env }) {
  const [command, ...args] = item.vector.spec.verify.command;
  const entry = Object.hasOwn(ENTRY_POINTS, command) ? ENTRY_POINTS[command] : null;
  if (entry?.[0] !== item.vector.project) throw new Error(`unexpected verifier ${command} for ${item.id}`);
  const argv = [runtime.executable, "-IB", "-c", CALL_ENTRY_POINT, entry[1], ...args.map((arg) => arg === "{path}" ? target : arg)];
  const { code, crashed, error } = await runVerifier(argv, { env, cwd: tmp });
  if (crashed || ![0, 1, 2].includes(code)) {
    return { outcome: "error", exit_code: code, reason: crashed ? "Python traceback" : error ? "could not launch verifier" : "unexpected termination" };
  }
  return { outcome: code === 0 ? "accept" : "reject", exit_code: code };
}

export function projection(document, pointers) {
  return pointers.map((pointer) => resolvePointer(document, pointer));
}

export async function readCandidate(item, target, file) {
  try {
    const document = item.candidate
      ? readDocument(item.candidate, file)
      : parseJson(decodeUtf8(await fs.readFile(item.vector.isDirectory ? path.join(target, file) : target)));
    return { document };
  } catch (error) {
    return { invalid: reject(`cannot read strict candidate JSON: ${error.message}`) };
  }
}

export function receipt(expected, candidate, pointers) {
  if (candidate.invalid) return candidate.invalid;
  try {
    const actual = canonicalizeRfc8785(projection(candidate.document, pointers));
    return expected.equals(actual) ? accept() : reject("receipt metadata differs");
  } catch (error) {
    return reject(`receipt field cannot be read: ${error.message}`);
  }
}

function mac(key, bytesHash) {
  return createHmac("sha256", key).update("decision-record-rewrite-study/v1\0").update(bytesHash).digest();
}

function signature(attested, key, candidateHash) {
  return timingSafeEqual(attested, mac(key, candidateHash))
    ? accept() : reject("detached record signature differs");
}

export function witnessAnchor(record, fields, cutoff) {
  const encode = canonicalizeRfc8785;
  let head = sha256(encode([cutoff, record.id]));
  for (const [index, event] of record.events.entries()) {
    const values = fields.map((field) => {
      if (!Object.hasOwn(event, field)) throw new Error(`missing event field ${field}`);
      return event[field];
    });
    head = sha256(encode([head, index, values]));
  }
  return { head, length: record.events.length };
}

export function witness(expected, candidate, pointer, fields, cutoff) {
  if (candidate.invalid) return candidate.invalid;
  try {
    const actual = witnessAnchor(resolvePointer(candidate.document, pointer), fields, cutoff);
    return expected.head === actual.head && expected.length === actual.length
      ? accept() : reject("event history differs from the witness at the reporting cutoff");
  } catch (error) {
    return reject(`witness history cannot be read: ${error.message}`);
  }
}

function referenceEvidence(item, hashes, manifest) {
  if (!item.reference) return {};
  const reference = readDocument(item.reference, item.template.primary);
  const { cutoff, developmentFields, generatedFields } = manifest.witnesses;
  const fields = item.corpus === "development" ? developmentFields : generatedFields;
  const pointer = item.template.witness;
  const evidence = {
    witness: pointer ? witnessAnchor(resolvePointer(reference, pointer), fields, cutoff) : null,
    fields,
    cutoff,
  };
  if (item.corpus === "generated") {
    evidence.receipt = canonicalizeRfc8785(projection(reference, item.template.receipt));
    evidence.signature = mac(manifest.fixtureKey, item.resign ? hashes.candidate_sha256 : hashes.reference_sha256);
  }
  return evidence;
}

export function claimedSchemaVersion(family, document, provenance) {
  const envelope = family === "control" ? document?.record
    : family === "policyEvaluation" ? document?.report : document;
  const version = envelope?.schema_version;
  if (family === "jevEvaluation" && version !== provenance?.schema_version) return null;
  return Number.isSafeInteger(version) ? version : null;
}

async function runCase(item, index, context) {
  const target = await materialize(item, context.tmp, index);
  const hashes = await hashCase(item);
  const evidence = referenceEvidence(item, hashes, context.manifest);
  const reasons = await strictBaselineReasons({ ...item.vector, abs: target }, context.baseline);
  const base = reasons.length ? { outcome: "reject", reasons } : accept();
  const primary = context.manifest.templates[item.family].primary;
  const candidate = await readCandidate(item, target, primary);
  const provenance = item.family === "jevEvaluation" ? await readCandidate(item, target, "provenance.json") : null;
  const { document } = candidate;
  const overlay = context.overlays.get(item.family);
  const stricter = base.outcome === "accept" && document && overlay && !overlay(document)
    ? { outcome: "reject", reasons: overlay.errors.map(({ instancePath, message }) => `${instancePath || "/"} ${message}`) }
    : base;
  const checks = {
    hash_schema: base,
    stronger_schema: stricter,
    receipt: inapplicable(),
    signature: inapplicable(),
    replay: await replay(item, target, context),
    witness: inapplicable(),
  };
  if (item.reference) {
    if (evidence.witness) {
      checks.witness = witness(evidence.witness, candidate, item.template.witness, evidence.fields, evidence.cutoff);
    }
    if (evidence.receipt) {
      checks.receipt = receipt(evidence.receipt, candidate, item.template.receipt);
      checks.signature = signature(evidence.signature, context.manifest.fixtureKey, hashes.candidate_sha256);
    }
  }
  return {
    id: item.id, corpus: item.corpus, family: item.family, class: item.class, truth: item.truth,
    schema_version: claimedSchemaVersion(item.family, document, provenance?.document),
    ...hashes, checks,
  };
}

function issuesFor(item, row) {
  const issues = [];
  if (Object.values(row.checks).some(({ outcome }) => outcome === "error")) issues.push("check execution error");
  if (item.expectedReplay !== undefined && item.expectedReplay !== row.checks.replay.exit_code) {
    issues.push(`manifest expected replay exit ${item.expectedReplay}`);
  }
  if (item.corpus === "generated" && item.truth === "valid" &&
      Object.values(row.checks).some(({ outcome }) => outcome === "reject")) {
    issues.push("generated valid control was rejected");
  }
  if (item.parity) {
    if (row.candidate_sha256 !== item.parity.sha256) issues.push("development case digest differs");
    for (const [key, expected] of Object.entries(item.parity.outcomes)) {
      const actual = row.checks[key === "stricter_schema" ? "stronger_schema" : key].outcome;
      if (actual !== expected) issues.push(`development ${key} outcome differs`);
    }
  }
  return issues.map((reason) => ({ case: item.id, reason }));
}

export async function evaluateRewriteStudy({ root, bin, manifestFile, jobs, log = () => {} }) {
  root = await fs.realpath(root);
  const { manifest, sha256: manifestHash } = await loadStudyManifest(manifestFile);
  const protocolHash = sha256(await fs.readFile(path.join(path.dirname(manifestFile), "PROTOCOL.md")));
  const commit = git(root, "rev-parse", "HEAD");
  if (commit !== manifest.baseline || git(root, "status", "--porcelain")) {
    throw new UsageError(`--rewrite-study requires a clean --root at ${manifest.baseline}`);
  }

  const { manifests, vectors } = await loadVectors(root);
  const cases = await expandCases(vectors, manifest);
  const ajv = newAjv();
  const overlays = new Map(Object.entries(manifest.templates).filter(([, t]) => t.overlay).map(
    ([family, template]) => [family, ajv.compile(manifest.overlays[template.overlay])],
  ));
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "decision-record-rewrite-"));
  try {
    const env = verifierEnvironment(bin, { home: tmp });
    const runtime = await verifierRuntime(root, bin, env);
    const context = { manifest, overlays, tmp, env, runtime, baseline: createBaseline(vectors) };
    log(`checking ${cases.length} records against pinned verifier source ${commit}`);
    const rows = await pool(cases, jobs, (item, index) => runCase(item, index, context));
    const issues = cases.flatMap((item, index) => issuesFor(item, rows[index]));
    const sourceFiles = await Promise.all(SOURCE_FILES.map(async (file) => [
      file, sha256(await fs.readFile(path.join(SOURCE_DIR, file))),
    ]));
    return {
      source: {
        verifier_commit: commit, python: runtime.version, node: process.version,
        protocol_sha256: protocolHash, manifest_sha256: manifestHash, conformance_manifests: manifests,
        evaluator_sha256: Object.fromEntries(sourceFiles),
      },
      issues,
      summary: summarize(rows),
      rows,
    };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

export async function writeRewriteStudy(out, result) {
  const parent = path.dirname(out);
  await fs.mkdir(parent, { recursive: true });
  const staging = await fs.mkdtemp(path.join(parent, ".rewrite-study-"));
  const { rows, ...summary } = result;
  try {
    await Promise.all([
      fs.writeFile(path.join(staging, "results.json"), JSON.stringify(summary, null, 2) + "\n"),
      fs.writeFile(path.join(staging, "cases.jsonl"), rows.map((row) => JSON.stringify(row)).join("\n") + "\n"),
      fs.writeFile(path.join(staging, "RESULTS.md"), renderStudy(result)),
    ]);
    await fs.mkdir(out);
    try {
      await fs.rename(staging, out);
    } catch (error) {
      await fs.rmdir(out);
      throw error;
    }
  } finally {
    await fs.rm(staging, { recursive: true, force: true });
  }
}
