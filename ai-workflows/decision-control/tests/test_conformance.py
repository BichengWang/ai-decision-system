"""Run the package verifier over every conformance vector and check every recorded digest."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from uuid import UUID

from decisioncontrol.jcs import canonicalize
from dc_support import jsonschema, load_schema, python_json_v1, validator

PROJECT = Path(__file__).resolve().parents[1]
CONFORMANCE = PROJECT / "conformance"
MANIFEST = json.loads((CONFORMANCE / "manifest.json").read_text(encoding="utf-8"))
EXIT = {"valid": 0, "tampered": 1, "invalid": 2}


def pointer(document, ref):
    """Resolve an RFC 6901 JSON Pointer."""
    if ref == "":
        return document
    assert ref.startswith("/"), ref
    for token in ref[1:].split("/"):
        token = token.replace("~1", "/").replace("~0", "~")
        document = document[int(token)] if isinstance(document, list) else document[token]
    return document


def load_generator():
    spec = importlib.util.spec_from_file_location("decisioncontrol_conformance_generate", CONFORMANCE / "generate.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def vector_file(vector, name="."):
    base = CONFORMANCE / vector["path"]
    return base if name == "." else base / name


def verify(vector, *, path_env=None, extra=()):
    path = str(vector_file(vector))
    command = [path if part == "{path}" else part for part in vector["verify"]["command"]]
    assert command[0] == "decision-control", command
    environment = {**os.environ, "PYTHONPATH": str(PROJECT)}
    if path_env is not None:
        environment["PATH"] = path_env
    return subprocess.run([sys.executable, "-m", "decisioncontrol", *command[1:], *extra], cwd=CONFORMANCE,
                          env=environment, capture_output=True, text=True, timeout=60)


class ManifestTests(unittest.TestCase):
    def test_committed_tree_equals_a_fresh_generation(self):
        fresh = load_generator().generate()
        committed = {path.relative_to(CONFORMANCE).as_posix(): path.read_bytes()
                     for path in CONFORMANCE.rglob("*")
                     if path.is_file() and path.relative_to(CONFORMANCE).parts[0] in ("valid", "tampered", "invalid", "manifest.json")}
        self.assertEqual(sorted(committed), sorted(fresh))
        for path, content in fresh.items():
            with self.subTest(path=path):
                self.assertEqual(committed[path], content)

    def test_manifest_shape_and_coverage(self):
        self.assertEqual((MANIFEST["format"], MANIFEST["package"]), (1, "decisioncontrol"))
        paths = [vector["path"] for vector in MANIFEST["vectors"]]
        self.assertEqual(len(paths), len(set(paths)))
        coverage = set()
        for vector in MANIFEST["vectors"]:
            with self.subTest(path=vector["path"]):
                self.assertTrue(vector["path"].startswith(vector["expect"] + "/"))
                self.assertEqual(vector["verify"]["exit_code"], EXIT[vector["expect"]])
                self.assertIn("{path}", vector["verify"]["command"])
                self.assertTrue(vector["note"])
                self.assertTrue(vector_file(vector).is_file())
                self.assertEqual(bool(vector.get("digests")), vector["expect"] == "valid")
                for document in vector.get("documents", []):
                    self.assertEqual(document["path"], ".")
                    self.assertTrue((PROJECT / document["schema"]).is_file())
                    name = Path(document["schema"]).name
                    coverage.add((vector["expect"], name))
        for name in ("record.v4.json", "record.v5.json", "record.v6.json", "evaluation.v2.json"):
            for expect in EXIT:
                self.assertIn((expect, name), coverage)
        for name in ("record.v1.json", "record.v2.json", "record.v3.json", "evaluation.v1.json"):
            for expect in ("valid", "tampered"):
                self.assertIn((expect, name), coverage)

    def test_noncanonical_decision_ids_are_invalid_vectors_for_schemas_4_and_5(self):
        by_path = {vector["path"]: vector for vector in MANIFEST["vectors"]}
        for version in (4, 5):
            for suffix in ("uppercase-id", "urn-id"):
                path = f"invalid/record-v{version}-{suffix}.json"
                with self.subTest(path=path):
                    vector = by_path[path]
                    self.assertEqual(vector["verify"]["exit_code"], 2)
                    self.assertEqual(vector["documents"],
                                     [{"path": ".", "schema": f"decisioncontrol/schema/record.v{version}.json",
                                       "schema_valid": False}])
                    document = json.loads(vector_file(vector).read_text(encoding="utf-8"))
                    self.assertEqual(document["record"]["schema_version"], version)
                    self.assertNotEqual(str(UUID(document["record"]["id"])), document["record"]["id"])
                    # The checksum is correct, so exit 2 comes from the id rule and not from a digest.
                    self.assertEqual(document["sha256"], hashlib.sha256(canonicalize(document["record"])).hexdigest())
                    done = verify(vector)
                    self.assertEqual(done.returncode, 2, done.stdout + done.stderr)
                    self.assertIn("lowercase hyphenated UUID", done.stderr)


class GeneratorCheckTests(unittest.TestCase):
    """``generate.py --check`` compares with the tree and never writes."""

    @classmethod
    def setUpClass(cls):
        cls.fresh = load_generator().generate()

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = Path(self.tmp.name) / "conformance"
        for path, content in self.fresh.items():
            (self.out / path).parent.mkdir(parents=True, exist_ok=True)
            (self.out / path).write_bytes(content)

    def generator(self, *args):
        return subprocess.run([sys.executable, str(CONFORMANCE / "generate.py"), *args],
                              capture_output=True, text=True, timeout=120)

    def snapshot(self):
        return {path.relative_to(self.out).as_posix(): path.read_bytes()
                for path in self.out.rglob("*") if path.is_file()}

    def test_committed_tree_passes(self):
        done = self.generator("--check")
        self.assertEqual((done.returncode, done.stdout, done.stderr), (0, "", ""))

    def test_an_identical_tree_passes_and_is_not_rewritten(self):
        before = self.snapshot()
        done = self.generator("--out", str(self.out), "--check")
        self.assertEqual((done.returncode, done.stdout, done.stderr), (0, "", ""))
        self.assertEqual(self.snapshot(), before)

    def test_a_changed_missing_or_extra_file_exits_1_and_nothing_is_written(self):
        record = sorted(path for path in self.fresh if path.startswith("valid/") and path.endswith(".json"))[0]
        canonical = sorted(path for path in self.fresh if path.endswith(".canonical"))[0]
        (self.out / record).write_bytes(self.fresh[record] + b" ")
        (self.out / canonical).unlink()
        (self.out / "invalid" / "stray.json").write_text("{}", encoding="utf-8")
        (self.out / "manifest.json").write_bytes(b"{}\n")
        before = self.snapshot()
        done = self.generator("--out", str(self.out), "--check")
        self.assertEqual(done.returncode, 1, done.stderr)
        self.assertEqual(done.stdout, "")
        self.assertEqual(sorted(line.removeprefix("differs: ") for line in done.stderr.splitlines()),
                         sorted([record, canonical, "invalid/stray.json", "manifest.json"]))
        self.assertEqual(self.snapshot(), before)

    def test_an_empty_directory_differs_and_stays_empty(self):
        empty = Path(self.tmp.name) / "empty"
        empty.mkdir()
        done = self.generator("--out", str(empty), "--check")
        self.assertEqual(done.returncode, 1)
        self.assertEqual(len(done.stderr.splitlines()), len(self.fresh))
        self.assertEqual(list(empty.iterdir()), [])

    def test_unknown_arguments_exit_2_and_write_nothing(self):
        before = self.snapshot()
        for args in (["--chek"], ["--check", "--verbose"], ["extra"]):
            with self.subTest(args=args):
                done = self.generator("--out", str(self.out), *args)
                self.assertEqual(done.returncode, 2, done.stderr)
                self.assertIn("unrecognized arguments", done.stderr)
        self.assertEqual(self.snapshot(), before)

    def test_without_check_the_generator_still_restores_the_tree(self):
        (self.out / "manifest.json").write_bytes(b"{}\n")
        done = self.generator("--out", str(self.out))
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(self.snapshot(), self.fresh)


def strictly_parseable(text):
    """True when the text is JSON without duplicate keys or NaN/Infinity literals."""
    def pairs(items):
        keys = [key for key, _ in items]
        if len(keys) != len(set(keys)):
            raise ValueError("duplicate key")
        return dict(items)

    def constant(name):
        raise ValueError(name)

    try:
        json.loads(text, object_pairs_hook=pairs, parse_constant=constant)
    except ValueError:
        return False
    return True


class DocumentCoverageTests(unittest.TestCase):
    def test_every_parseable_invalid_vector_declares_its_schema_result(self):
        parseable = 0
        for vector in MANIFEST["vectors"]:
            if vector["expect"] != "invalid":
                continue
            text = vector_file(vector).read_text(encoding="utf-8")
            with self.subTest(path=vector["path"]):
                if strictly_parseable(text):
                    parseable += 1
                    self.assertTrue(vector.get("documents"), "parseable invalid vector needs a documents entry")
                    self.assertTrue(all(entry["schema_valid"] is False for entry in vector["documents"]))
                else:
                    self.assertNotIn("documents", vector)
        self.assertGreaterEqual(parseable, 10)


EXTERNAL = [vector for vector in MANIFEST["vectors"] if "record-v5-opa-" in vector["path"]
            or "record-v5-cedar-" in vector["path"]]


class PolicyEngineVectorTests(unittest.TestCase):
    """Frozen OPA and Cedar decisions: digest-only without the tools, re-evaluated with them."""

    def setUp(self):
        self.empty = tempfile.TemporaryDirectory()
        self.addCleanup(self.empty.cleanup)

    def test_every_engine_has_valid_and_tampered_vectors(self):
        for engine in ("opa", "cedar"):
            kinds = {vector["expect"] for vector in EXTERNAL if f"record-v5-{engine}-" in vector["path"]}
            self.assertEqual(kinds, {"valid", "tampered", "invalid"}, engine)

    def test_valid_vectors_are_digest_only_when_no_tool_is_on_path(self):
        checked = 0
        for vector in EXTERNAL:
            if vector["expect"] != "valid":
                continue
            with self.subTest(path=vector["path"]):
                completed = verify(vector, path_env=self.empty.name)
                self.assertEqual(completed.returncode, 0, completed.stderr)
                external = json.loads(completed.stdout)["external_policy"]
                self.assertEqual(external["verification"], "digest-only")
                self.assertIn("policy NOT re-evaluated", completed.stderr)
                strict = verify(vector, path_env=self.empty.name, extra=("--require-reevaluation",))
                self.assertEqual(strict.returncode, 2, strict.stderr)
                self.assertEqual(strict.stdout, "")
                checked += 1
        self.assertGreaterEqual(checked, 8)

    def test_tampered_and_invalid_vectors_fail_without_any_tool(self):
        for vector in EXTERNAL:
            if vector["expect"] == "valid":
                continue
            with self.subTest(path=vector["path"]):
                completed = verify(vector, path_env=self.empty.name)
                self.assertEqual(completed.returncode, vector["verify"]["exit_code"], completed.stderr)

    @unittest.skipUnless(shutil.which("opa") and shutil.which("cedar"), "opa and cedar are required")
    def test_valid_vectors_are_reevaluated_when_the_tools_are_installed(self):
        for vector in EXTERNAL:
            if vector["expect"] != "valid":
                continue
            with self.subTest(path=vector["path"]):
                completed = verify(vector, extra=("--require-reevaluation",))
                self.assertEqual(completed.returncode, 0, completed.stderr)
                self.assertEqual(json.loads(completed.stdout)["external_policy"]["verification"], "reevaluated")


class VerifierTests(unittest.TestCase):
    def test_min_schema_version_checks_claim_before_replay(self):
        cases = (
            ("valid/record-v6-review-approved-executed.json", "6", 0, 0),
            ("valid/record-v4-review-approved-executed.json", "5", 0, 2),
            ("tampered/record-v4-review-note-edit-stale-checksum.json", "5", 1, 2),
            ("tampered/record-v6-review-target-mismatch.json", "6", 1, 1),
            ("valid/evaluation-v2-gate-pass.json", "2", 0, 0),
            ("valid/evaluation-v1-gate-fail.json", "2", 0, 2),
            ("tampered/evaluation-v1-metric-edit-stale-checksum.json", "2", 1, 2),
            ("tampered/evaluation-v2-metric-edit-stale-checksum.json", "2", 1, 1),
        )
        vectors = {vector["path"]: vector for vector in MANIFEST["vectors"]}
        for path, floor, before, expected in cases:
            with self.subTest(path=path):
                self.assertEqual(verify(vectors[path]).returncode, before)
                done = verify(vectors[path], extra=("--min-schema-version", floor))
                self.assertEqual(done.returncode, expected, done.stdout + done.stderr)
                if expected == 2:
                    self.assertEqual(done.stdout, "")
                    self.assertEqual(len(done.stderr.splitlines()), 1)
                    self.assertIn("unsupported", done.stderr)
                    version = json.loads(vector_file(vectors[path]).read_text(encoding="utf-8"))
                    version = version.get("record", version.get("report"))["schema_version"]
                    self.assertIn(str(version), done.stderr)
                    self.assertIn(floor, done.stderr)

    def test_min_schema_version_requires_positive_integer(self):
        for command in ("replay", "replay-evaluation"):
            vector = next(v for v in MANIFEST["vectors"] if v["verify"]["command"][1] == command)
            for value in ("0", "-1", "1.5", "nope"):
                with self.subTest(command=command, value=value):
                    done = verify(vector, extra=("--min-schema-version", value))
                    self.assertEqual(done.returncode, 2)
                    self.assertIn("error: argument --min-schema-version:", done.stderr)

    def test_malformed_records_keep_exit_2_with_floor(self):
        for vector in MANIFEST["vectors"]:
            if vector["expect"] == "invalid":
                with self.subTest(path=vector["path"]):
                    done = verify(vector, extra=("--min-schema-version", "5"))
                    self.assertEqual(done.returncode, 2, done.stderr)

    def test_verifier_exit_codes(self):
        for vector in MANIFEST["vectors"]:
            with self.subTest(path=vector["path"]):
                completed = verify(vector)
                self.assertEqual(completed.returncode, vector["verify"]["exit_code"], completed.stderr)
                if vector["expect"] == "valid":
                    self.assertEqual(json.loads(completed.stdout)["valid"], True)
                else:
                    self.assertTrue(completed.stderr.startswith("decision-control: "), completed.stderr)

    def test_tampered_vectors_include_recomputed_checksums_the_replay_still_rejects(self):
        notes = [vector["note"] for vector in MANIFEST["vectors"] if vector["expect"] == "tampered"]
        self.assertTrue(any("self-approval" in note and "recompute" in note for note in notes))
        self.assertTrue(any("frozen policy" in note.lower() or "policy.min_probability" in note for note in notes))


class DigestTests(unittest.TestCase):
    def test_every_digest_entry(self):
        checked = 0
        for vector in MANIFEST["vectors"]:
            if vector["expect"] != "valid":
                continue
            for entry in vector["digests"]:
                with self.subTest(path=vector["path"], value=entry["value"]):
                    document = json.loads(vector_file(vector, entry["document"]).read_text(encoding="utf-8"))
                    recorded = pointer(document, entry["value"])
                    self.assertRegex(recorded, "^[0-9a-f]{64}$")
                    covered = pointer(document, entry["covers"])
                    for member in entry["exclude"]:
                        self.assertIn(member, covered)
                        covered = {key: value for key, value in covered.items() if key != member}
                    canonical_file = (CONFORMANCE / entry["canonical_file"]).read_bytes()
                    form = entry["canonicalization"]
                    expected = canonicalize(covered) if form == "rfc8785" else python_json_v1(covered)
                    self.assertIn(form, ("rfc8785", "python-json-v1"))
                    self.assertEqual(canonical_file, expected)
                    self.assertEqual(json.loads(canonical_file.decode("utf-8")), covered)
                    self.assertEqual(hashlib.sha256(canonical_file).hexdigest(), recorded)
                    self.assertFalse(canonical_file.endswith(b"\n"))
                    checked += 1
        self.assertGreaterEqual(checked, 20)

    def test_whole_number_floats_distinguish_the_two_canonical_forms(self):
        by_path = {vector["path"]: vector for vector in MANIFEST["vectors"]}
        for stem, form in (("record-v4-whole-number-float-executed", b"1"), ("record-v3-whole-number-float-executed", b"1.0")):
            canonical = (CONFORMANCE / "valid" / f"{stem}.record.canonical").read_bytes()
            self.assertIn(b'"probability":' + form + b",", canonical)
            self.assertIn(f"valid/{stem}.json", by_path)


@unittest.skipIf(jsonschema is None, "jsonschema is a dev/CI-only dependency")
class VectorSchemaTests(unittest.TestCase):
    def test_documents_match_their_schema_expectation(self):
        checked = 0
        for vector in MANIFEST["vectors"]:
            for entry in vector.get("documents", []):
                document = json.loads(vector_file(vector, entry["path"]).read_text(encoding="utf-8"))
                with self.subTest(path=vector["path"]):
                    self.assertEqual(validator(Path(entry["schema"]).name).is_valid(document),
                                     entry["schema_valid"])
                    checked += 1
        self.assertGreaterEqual(checked, 50)

    def test_schema_files_referenced_by_the_manifest_exist_in_the_package(self):
        for vector in MANIFEST["vectors"]:
            for entry in vector.get("documents", []):
                self.assertEqual(load_schema(Path(entry["schema"]).name)["$id"].rsplit("/", 1)[1],
                                 Path(entry["schema"]).name)


if __name__ == "__main__":
    unittest.main()
