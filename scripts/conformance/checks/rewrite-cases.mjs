import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import { canonicalizeRfc8785 } from "./canonical.mjs";
import { contained, withoutMembers } from "./conformance.mjs";
import { canonicalBytes } from "./evaluate.mjs";
import { decodeUtf8, parseJson, RawNumber, rawNumber, resolvePointer } from "./json.mjs";

export const sha256 = (input) => createHash("sha256").update(input).digest("hex");

function pointerMember(document, pointer) {
  const split = pointer.lastIndexOf("/");
  const parent = resolvePointer(document, pointer.slice(0, split));
  const name = pointer.slice(split + 1).replaceAll("~1", "/").replaceAll("~0", "~");
  if (split < 0 || !Object.hasOwn(parent, name)) throw new Error(`unknown edit target ${pointer}`);
  return { parent, name };
}

export function readDocument(files, name, options) {
  if (!files.has(name)) throw new Error(`missing artifact file ${name}`);
  return parseJson(decodeUtf8(files.get(name)), options);
}

function encodeJson(value) {
  if (value instanceof RawNumber) return value.text;
  if (Array.isArray(value)) return `[${value.map(encodeJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const members = Object.entries(value).map(([key, member]) => `${JSON.stringify(key)}:${encodeJson(member)}`);
    return `{${members.join(",")}}`;
  }
  return JSON.stringify(value);
}

const jsonBytes = (document) => Buffer.from(encodeJson(document) + "\n");

async function readArtifact(vector) {
  if (!vector.isDirectory) return new Map([[".", await fs.readFile(vector.abs)]]);
  const entries = await fs.readdir(vector.abs, { withFileTypes: true });
  if (entries.some((entry) => !entry.isFile())) throw new Error(`non-file member of ${vector.path}`);
  return new Map(await Promise.all(entries.map(async ({ name }) => [name, await fs.readFile(path.join(vector.abs, name))])));
}

export function artifactDigest(files) {
  if (files.has(".")) return sha256(files.get("."));
  const entries = [...files.keys()].sort().map((name) => [name, sha256(files.get(name))]);
  return sha256(canonicalizeRfc8785(entries));
}

export function familyOf(vector) {
  switch (vector.spec.verify.command[0]) {
    case "experiment-gate-verify": return "gate";
    case "decision-control": return vector.spec.verify.command[1] === "replay-evaluation" ? "policyEvaluation" : "control";
    case "jev-decision-verify": return vector.isDirectory ? "jevEvaluation" : "answer";
    default: throw new Error(`unknown verifier for ${vector.project}/${vector.path}`);
  }
}

export function expandTokens(value, tokens) {
  if (typeof value !== "string") return value;
  const pattern = /@([a-z]+)@/g;
  const matches = [...value.matchAll(pattern)];
  for (const [, name] of matches) {
    if (!Object.hasOwn(tokens, name)) throw new Error(`unknown generator token ${name}`);
  }
  if (matches.length === 1 && matches[0][0] === value) return tokens[matches[0][1]];
  return value.replace(pattern, (_, name) => String(tokens[name]));
}

function editArtifact(files, edits = [], tokens = {}, encoding) {
  const docs = new Map();
  for (const [file, pointer, ...value] of edits) {
    if (value.length > 1) throw new Error(`too many values for ${file}#${pointer}`);
    if (!docs.has(file)) docs.set(file, readDocument(files, file, encoding));
    const { parent, name } = pointerMember(docs.get(file), pointer);
    if (value.length) parent[name] = expandTokens(value[0], tokens);
    else if (Array.isArray(parent)) parent.splice(Number(name), 1);
    else delete parent[name];
  }
  for (const [file, doc] of docs) files.set(file, jsonBytes(doc));
}

function resealArtifact(files, vector, encoding) {
  const documents = new Map();
  // Digest rules in the pinned manifests list envelopes before nested fields.
  for (const rule of [...(vector.spec.digests ?? [])].reverse()) {
    const { document, value, canonicalization } = rule;
    if (!documents.has(document)) documents.set(document, readDocument(files, document, encoding));
    const doc = documents.get(document);
    const { parent, name } = pointerMember(doc, value);
    if (canonicalization === "bytes") {
      const bytes = files.get(rule.covers_file);
      if (!bytes) throw new Error(`missing covered file ${rule.covers_file}`);
      parent[name] = sha256(bytes);
    } else {
      const covered = withoutMembers(resolvePointer(doc, rule.covers), rule.exclude ?? []);
      // Python's canonical form requires explicit float and integer lexemes.
      parent[name] = sha256(canonicalBytes(covered, canonicalization));
    }
  }
  for (const [file, doc] of documents) files.set(file, jsonBytes(doc));
}

function reexportArtifact(files, vector, encoding) {
  for (const { path: file } of vector.spec.documents) {
    const serialized = jsonBytes(readDocument(files, file, encoding));
    files.set(file, encoding ? Buffer.concat([Buffer.from("\n"), serialized]) : serialized);
  }
  if (vector.isDirectory) {
    resealArtifact(files, vector, encoding);
    if (encoding) {
      files.set("provenance.json", Buffer.concat([Buffer.from("\n"), files.get("provenance.json")]));
    }
  }
}

function prependDuplicate(files, [file, key, value]) {
  const text = decodeUtf8(files.get(file));
  if (!Object.hasOwn(readDocument(files, file), key)) throw new Error(`duplicate field ${key} is absent`);
  files.set(file, Buffer.from(text.replace(/^(\s*\{)/, `$1${JSON.stringify(key)}:${JSON.stringify(value)},`)));
}

function lookupVector(vectors, project, fixture) {
  const vector = vectors.find((v) => v.project === project && v.path === fixture && v.expect === "valid");
  if (!vector) throw new Error(`unknown valid template ${project}/${fixture}`);
  return vector;
}

export async function expandCases(vectors, manifest) {
  if (vectors.length !== manifest.expectedCounts.conformance) throw new Error("unexpected conformance corpus size");
  const conformance = vectors.map((vector) => ({
    id: `conformance/${vector.project}/${vector.path}`,
    corpus: "conformance",
    family: familyOf(vector),
    class: vector.expect,
    truth: vector.expect === "valid" ? "valid" : "adverse",
    expectedReplay: vector.spec.verify.exit_code,
    vector,
  }));
  const cases = [...conformance, ...await expandStudyCases(vectors, manifest)];
  if (new Set(cases.map(({ id }) => id)).size !== cases.length) throw new Error("duplicate study case ID");
  return cases;
}

export async function expandStudyCases(vectors, manifest) {
  const sources = new Map();
  const generated = [];
  const development = [];
  for (const [family, template] of Object.entries(manifest.templates)) {
    const vector = lookupVector(vectors, template.project, template.fixture);
    if (familyOf(vector) !== family) throw new Error(`template family mismatch for ${template.fixture}`);
    const files = await readArtifact(vector);
    const source = { vector, template, files };
    sources.set(family, source);
    for (const [offset, index] of manifest.indices.entries()) {
      const encoding = { number: rawNumber };
      const tokens = { index, seed: manifest.seedBase + index, probability: manifest.probabilities[offset] };
      const reference = new Map(files);
      if (template.replace) {
        const [from, to] = template.replace;
        const expanded = expandTokens(to, tokens);
        for (const [name, bytes] of reference) {
          reference.set(name, Buffer.from(decodeUtf8(bytes).replaceAll(from, expanded)));
        }
      }
      editArtifact(reference, template.generate, tokens, encoding);
      resealArtifact(reference, vector, encoding);
      const references = new Map([["original", reference]]);
      for (const [name, edits] of Object.entries(template.references ?? {})) {
        const alternate = new Map(reference);
        editArtifact(alternate, edits, tokens, encoding);
        resealArtifact(alternate, vector, encoding);
        references.set(name, alternate);
      }
      const controls = [{ id: "original", class: "original" }, { id: "reexport", class: "reexport" }];
      for (const variant of [...controls, ...template.variants]) {
        const { id } = variant;
        const candidateVector = variant.schemaFrom
          ? lookupVector(vectors, vector.project, variant.schemaFrom) : vector;
        const candidate = applyVariant(reference, variant, candidateVector, tokens, encoding);
        const original = references.get(variant.reference ?? "original");
        if (!original) throw new Error(`unknown reference for ${family}/${id}`);
        generated.push({
          id: `generated/${family}/${index}/${id}`, corpus: "generated", family,
          class: variant.class, truth: id === "original" || id === "reexport" ? "valid" : "adverse",
          vector: candidateVector, template, candidate, reference: original, seedSource: files, seedVector: vector,
          resign: id === "reexport" || variant.resign === true,
        });
      }
    }
  }
  for (const row of manifest.development) {
    const source = sources.get(row.template);
    const { vector, template, files } = source;
    const variant = row.variant === "original" || row.variant === "reexport"
      ? { id: row.variant, class: row.variant }
      : template.variants.find(({ id }) => id === row.variant);
    development.push({
      id: `development/${row.id}`, corpus: "development", family: row.template,
      class: variant.class, truth: row.expected, vector, template, reference: files, seedSource: files,
      candidate: applyVariant(files, variant, vector), parity: row,
    });
  }
  const corpora = { generated, development };
  for (const [name, rows] of Object.entries(corpora)) {
    if (rows.length !== manifest.expectedCounts[name]) throw new Error(`unexpected ${name} corpus size`);
  }
  return [...generated, ...development];
}

function applyVariant(source, variant, vector, tokens, encoding) {
  const files = new Map(source);
  if (variant.id === "reexport") reexportArtifact(files, vector, encoding);
  else {
    editArtifact(files, variant.edits, tokens, encoding);
    if (variant.reseal) resealArtifact(files, vector, encoding);
    if (variant.duplicate) prependDuplicate(files, variant.duplicate);
  }
  return files;
}

export async function materialize(item, tmp, index) {
  if (!item.candidate) return item.vector.abs;
  const target = path.join(tmp, String(index));
  if (!item.vector.isDirectory) {
    await fs.writeFile(target, item.candidate.get("."));
  } else {
    await fs.mkdir(target);
    await Promise.all([...item.candidate].map(([file, bytes]) =>
      fs.writeFile(contained(target, file, "artifact file"), bytes)));
  }
  return target;
}

export async function hashCase(item) {
  const candidate = item.candidate ?? await readArtifact(item.vector);
  const source = item.seedVector ?? item.vector;
  return {
    source_fixture: `${source.project}/${source.path}`,
    validation_schemas: Object.fromEntries((item.vector.spec.documents ?? []).map(({ path, schema }) => [path, schema])),
    candidate_sha256: artifactDigest(candidate),
    reference_sha256: item.reference ? artifactDigest(item.reference) : null,
    seed_source_sha256: item.seedSource ? artifactDigest(item.seedSource) : null,
  };
}
