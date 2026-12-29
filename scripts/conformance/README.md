# Conformance cross-check

A Node program, with no Python in the loop, that re-checks every conformance
manifest under `ai-workflows/<project>/conformance/manifest.json`:

1. the manifest matches [`manifest.schema.json`](manifest.schema.json);
2. every `documents` entry validates (or fails, as declared by `schema_valid`)
   against its JSON Schema with Ajv 2020-12 (strict mode, `ajv-formats`);
3. for every `valid` vector, every `digests` entry is recomputed from the vector
   and compared with the recorded digest, using a JavaScript canonicalizer that
   shares no code with the Python packages.

It exists so that a second implementation, in another language, disagrees loudly
if a Python canonicalizer, a schema, or a vector drifts. It checks internal
consistency of committed vectors. It does not run the Python verifiers (each
project's own tests do that), authenticate anything, or show adoption.

```sh
cd scripts/conformance
npm ci                      # pinned: package.json + package-lock.json
node --test                 # self-tests: a wrong digest, a schema violation and a
                            # non-canonical file are each caught
node verify.mjs             # all manifests in this checkout (exit 1 on any discrepancy)
node verify.mjs /path/to/checkout
```

With no manifests, `verify.mjs` prints `0 manifests found` and exits 0. CI runs
this as the `conformance (node)` check of
[`.github/workflows/conformance.yml`](../../.github/workflows/conformance.yml) on
every change to a manifest, vector, package `schema/` directory or this folder.

## Offline evaluation

`evaluate.mjs` runs every vector through its package verifier, the manifest's
`verify.command` as a subprocess, and writes `results.json` and `RESULTS.md`:
vector counts, a hash + JSON Schema baseline against the verifiers, a stale and a
resealed single-leaf mutation matrix per record type, record sizes and CLI verify
latency. The sweep also runs the strict baseline on every edited record, on the
files its verifier gets, and reports per record type and mode how many edits the
baseline rejects, how many only the verifier or only the baseline rejects, and how
many pass both (`baseline_strict`), with the baseline's verdict split by verifier
exit code; `undetected_field_counts` counts the passes per field. It needs the
three packages installed from this checkout:

```sh
python3 -m venv /tmp/ads-venv
/tmp/ads-venv/bin/pip install ../../ai-workflows/{experiment-gate,jev-decision,decision-control}
npm run evaluate -- --bin /tmp/ads-venv/bin --out /tmp/ads-eval   # ~8,700 runs, minutes
```

Resealing recomputes every digest a verifier checks: the manifests' and the
embedded ones listed in `EMBEDDED_DIGESTS` (`checks/evaluate.mjs`). A run fails if
a valid vector holds a 64-hex value that neither accounts for. Verifiers get a PATH
of `--bin`, `/usr/bin` and `/bin` only, so OPA and Cedar decisions replay
digest-only; `--inherit-path` passes the caller's PATH instead, and
`--compare-inherit-path` runs the sweep both ways. `--latency-runs 0` skips
latency. [`results/`](results/RESULTS.md) holds one run without latency, which is
deterministic; regenerate it with `--out results --latency-runs 0
--compare-inherit-path` when vectors or verifiers change. It names the manifests'
SHA-256s, the source commit and the git tree ids of the packages and the
evaluator, which stay the same after a squash merge. The committed run is from
`56cdcd0`, with Node v26.10.0, Python 3.13.16 and opa 1.21.2 on the caller's
PATH. The workshop paper's E1 numbers come from it. Later commits add vectors,
such as the record schema 6 ones, so a sweep there gives other counts, and
regenerating `results/` would change those numbers. To reproduce the committed
run, run these commands from `scripts/conformance`, with those versions first on
PATH:

```sh
e1_tmp=$(mktemp -d)
git clone --shared --no-checkout ../.. "$e1_tmp/main"
git -C "$e1_tmp/main" checkout --detach 56cdcd0f6a7c4e5c0cd09e449e39d9abb4811c76
python3 -m venv "$e1_tmp/venv"
"$e1_tmp/venv/bin/pip" install "$e1_tmp"/main/ai-workflows/{experiment-gate,jev-decision,decision-control}
(cd "$e1_tmp/main/scripts/conformance" && npm ci &&
  node evaluate.mjs --bin "$e1_tmp/venv/bin" --out "$e1_tmp/results" --latency-runs 0 --compare-inherit-path)
diff -r results "$e1_tmp/results"
```

`node --test` covers the evaluator with a stub verifier, so CI needs no Python;
CI does not run the sweep.

## Decision record rewrite study

[Protocol](rewrite-study/PROTOCOL.md) and [frozen baseline cases](rewrite-study/baseline.json)
define the P-038 synthetic comparison. [Baseline results](rewrite-study/results/RESULTS.md)
separate the conformance fixtures, generated corpus and eight development controls.
The [per-case output](rewrite-study/results/cases.jsonl) preserves outcomes and hashes.
It reports the candidate's claimed schema version separately from the validation schemas.
Unreadable, absent or conflicting version claims are recorded as `null`. The source
fixture identifies the seed bytes for generated and development cases, including downgrades.

Run from `scripts/conformance` after `npm ci`. Use Node 20+ and Python 3.11+.
These packages have no runtime dependencies outside the standard library. The
committed results were made with Node 25.6.1 and Python 3.13.9, and a byte
comparison needs those versions. `results.json` also records the SHA-256 of each
runner file, and the schema 6 change (#336) edited `checks/evaluate.mjs`. From a
checkout at `c3d25d7`, the commands below reproduce every byte. From a later commit
such as `bd9ee2b`, they reproduce `cases.jsonl` and `RESULTS.md`, and `diff -r`
reports only that one hash in `results.json`.

```sh
study_tmp=$(mktemp -d)
git clone --shared --no-checkout ../.. "$study_tmp/main"
git -C "$study_tmp/main" checkout --detach 2a59c6d18fe6093cda8ee87ccf27eca09883e211
python3 -m venv --without-pip "$study_tmp/venv"
study_site=$("$study_tmp/venv/bin/python" -c 'import sysconfig; print(sysconfig.get_path("purelib"))')
for project in experiment-gate decision-control jev-decision; do
  printf '%s\n' "$study_tmp/main/ai-workflows/$project"
done > "$study_site/decision-record-study.pth"
node evaluate.mjs --rewrite-study rewrite-study/baseline.json \
  --root "$study_tmp/main" --bin "$study_tmp/venv/bin" --out "$study_tmp/results"
diff -r rewrite-study/results "$study_tmp/results"
```

The runner checks the baseline revision and the package import paths, then uses
the same isolated Python interpreter to replay each case. The output directory must
be new. The study measures the pinned CLI behavior with OPA, Cedar and cosign
absent. Status 1 preserves a report for a discrepant replay, control or execution
error. Status 2 indicates invalid configuration or an unexpected failure.

Three evidence boundaries matter when interpreting the baseline:

- The Jev evaluation receipt reads backend, model, status, and source from
  `evaluation.json`. It sees neither schema version nor `provenance.json`, so
  the four generated duplicate-version cases in `provenance.json` pass the receipt.
- The inherited hash-and-schema baseline parses the files declared by each
  directory vector. The historical Jev duplicate-provenance vector declares no
  documents, so both schema baselines accept it and replay rejects it.
- Replay uses the shared verifier runner. An attempt that ends without an exit
  code can be retried, up to three attempts total. If no attempt yields an exit
  code, the report records an execution error.

### Matched schema 6 follow-up

The [follow-up protocol](rewrite-study/POST_FIX_PROTOCOL.md) fixed the cohort
before measurement. Use the setup above with a separate checkout at
`0b7c825a316435f2d7933558c6489b089960e8e7` instead of the pre-fix revision
and point the venv at that checkout. Then run from `scripts/conformance`:

```sh
node rewrite-study/compare-schema6.mjs "$study_tmp/main" "$study_tmp/venv/bin" > "$study_tmp/schema6.json"
cmp "$study_tmp/schema6.json" rewrite-study/schema6-results.json
```

The command prints per-case hashes and outcomes and leaves the frozen baseline
untouched. Exit 1 flags a control, parity, or execution failure; exit 2 indicates
that the comparison could not run. [`schema6-results.json`](rewrite-study/schema6-results.json)
is the committed run, made with Node v26.10.0 and Python 3.13.16; a byte
comparison needs the same versions.

| Matched case | Pairs | Schema 5 replay rejects | Schema 6 hash + schema rejects | Schema 6 replay rejects |
| --- | ---: | ---: | ---: | ---: |
| Backward approval time | 4 | 0 | 0 | 4 |
| Copied approval, donor's review binding kept | 4 | 0 | 4 | 4 |
| Omitted execution | 4 | 0 | 0 | 0 |
| Changed review note | 4 | 0 | 0 | 0 |
| Valid original or equivalent re-export | 8 | 0 | 0 | 0 |

All 44 archived generated Decision Control cases keep their pre-fix exit codes,
including the four version downgrades, which still pass. The copied approvals
keep their donor's review binding; a writer who also recomputes that binding is
not tested, and neither is a minimum schema version.

### Stored-relation comparator (P-040)

The [comparator protocol](rewrite-study/COMPARATOR_PROTOCOL.md) fixes stored-field rules for gate and Jev records, layered on hash + schema and paired with archived E2 replay exits. It includes valid conformance controls and excludes Decision Control records. No comparator study has been run; a later authorized run needs a clean checkout at the protocol's input revision and prints JSON without changing E2:

```sh
node rewrite-study/compare-rules.mjs /path/to/pinned-checkout > /tmp/rule-comparison.json
```

## Manifest rules

The format is specified in [DECISION_RECORDS](../../docs/DECISION_RECORDS.md#conformance-vectors).
Beyond the JSON Schema, the checker enforces:

- `path` and `canonical_file` are relative to `conformance/`. `documents[].path`,
  `digests[].document` and `covers_file` are relative to the vector path: `.` for
  a file vector, a file inside it for a directory vector. `schema` is relative to
  `ai-workflows/<project>/`. Nothing may leave its base directory.
- A vector lives under the directory named by its `expect` (`valid/`, `tampered/`,
  `invalid/`) and `verify.exit_code` is 0, 1 or 2 accordingly.
- Every file under `valid/`, `tampered/` and `invalid/` is referenced by a vector,
  digest `canonical_file` or `covers_file`, so no vector goes unchecked.
- A `valid` vector declares a non-empty `documents` list, and every digest's
  `document` has a `documents` entry, so the record it digests is schema-validated.
- Every schema file under `ai-workflows/<project>/*/schema/`, referenced or not,
  has a string `$id`, loads into one Ajv instance (so `$ref` between files
  resolves) and compiles in strict mode.
- Digests of `tampered` and `invalid` vectors are not recomputed; they are
  expected to disagree with their content.

## Digest recomputation

Documents are read with a strict JSON reader (`checks/json.mjs`): duplicate object
keys are an error, and an integer literal outside +-(2^53-1) is kept exactly as a
BigInt instead of being rounded.

| `canonicalization` | Check |
| --- | --- |
| `rfc8785` | Re-canonicalize the covered value (after removing `exclude` members; each must exist) per RFC 8785 and compare byte for byte with `canonical_file`; SHA-256 of those bytes must equal the recorded digest. Integers outside the I-JSON range, non-finite numbers and lone surrogates fail. |
| `python-json-v1` | The covered value is read from the document keeping each number's literal (so `0` and `0.0`, and `0.0` and `-0.0`, stay different), then serialized Python's way: keys sorted by code point, compact separators, unescaped non-ASCII, integers as canonical decimal, floats as Python's `repr` of the parsed double (shortest round-trip digits, fixed notation for exponents -4 to 15, otherwise `1e-07` / `1.5e+16`). The bytes must equal `canonical_file`, and their SHA-256 must equal the recorded digest. The float spelling is cross-checked against Python on 6000 doubles in the self-tests. |
| `bytes` | SHA-256 of the exact bytes of `covers_file` must equal the recorded digest. |

Schema validation reads documents with `JSON.parse`, like any JSON Schema
consumer, so a duplicate key is not a schema violation; duplicate keys are caught
by the digest reader and by each package's own verifier.

## Dependencies

`ajv` and `ajv-formats` are the only dependencies, pinned to exact versions in
`package.json` and `package-lock.json`; CI installs with `npm ci`. The checker
uses the Ajv library rather than `ajv-cli` so that one process can resolve
`$ref` between the schema files of a project and report failures per vector.
Update both pins together, run `node --test`, and commit the lockfile.
`test/jcs_vectors.json` is the shared RFC 8785 vector file also committed in each
package's tests.
