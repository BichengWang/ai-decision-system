"""Verify schema 6 replay semantics and the legacy version boundary."""

from copy import deepcopy
from contextlib import closing
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from dc_support import rehash_record, sha256_for
from decisioncontrol import DecisionError, Recommendation, RoutingPolicy, StateError, TicketStore, export_record, replay
from decisioncontrol.models import RecordMismatch

PROJECT = Path(__file__).resolve().parents[1]
VECTORS = PROJECT / "conformance" / "valid"
SUBMITTED = "2026-01-15T09:00:00Z"
REVIEWED = "2026-01-15T09:05:00Z"
EARLIER = "2026-01-15T08:59:59Z"


def vector(stem):
    return json.loads((VECTORS / f"record-{stem}.json").read_text(encoding="utf-8"))


class RecordV6ReplayTests(unittest.TestCase):
    def test_chronology_is_checked_after_a_valid_envelope_checksum(self):
        approved = vector("v6-review-approved-executed")
        cancelled = vector("v6-review-cancelled")
        before_review = deepcopy(approved)
        before_review["record"]["events"][1]["at"] = EARLIER
        before_review["record"]["review"]["at"] = EARLIER
        approved["record"]["events"][-1]["at"] = SUBMITTED
        stale = deepcopy(approved)
        stale["record"].update(status="STALE", result=None)
        stale["record"]["events"][-1]["event"] = "STALE"
        cancelled["record"]["events"][-1]["at"] = EARLIER
        for envelope in (before_review, approved, stale, cancelled):
            with self.subTest(status=envelope["record"]["status"], time=envelope["record"]["events"][-1]["at"]):
                with self.assertRaisesRegex(RecordMismatch, "timestamps are out of order"):
                    replay(rehash_record(envelope))
                with self.assertRaisesRegex(RecordMismatch, "timestamps are out of order"):
                    export_record(envelope["record"])

    def test_equal_instants_with_different_utc_spelling_and_fraction_width(self):
        envelope = vector("v6-review-approved-executed")
        record = envelope["record"]
        record["events"][1]["at"] = record["review"]["at"] = "2026-01-15T09:05:00.123456700+00:00"
        record["events"][2]["at"] = "2026-01-15T09:05:00.1234567Z"
        self.assertTrue(replay(rehash_record(envelope))["valid"])
        record["events"][2]["at"] = "2026-01-15T09:05:00.1234566Z"
        with self.assertRaisesRegex(RecordMismatch, "timestamps are out of order"):
            replay(rehash_record(envelope))

    def test_review_binding_covers_decision_and_frozen_context(self):
        for change in ("id", "recommendation", "ticket", "policy"):
            envelope = vector("v6-review-approved-executed")
            record = envelope["record"]
            if change == "id":
                record["id"] = "00000000-0000-4000-8000-000000000001"
            elif change == "recommendation":
                record["recommendation"]["model"] = "another-model"
            elif change == "ticket":
                record["ticket"]["revision"] += 1
                record["result"]["revision"] += 1
            else:
                record["policy"]["version"] = "another-policy"
                record["policy_sha256"] = sha256_for(record["policy"], 6, 4)
            with self.subTest(change=change):
                with self.assertRaisesRegex(RecordMismatch, "decision_sha256 does not match"):
                    replay(rehash_record(envelope))

    def test_missing_or_malformed_binding_is_invalid_input(self):
        for stem, location in (("approved-executed", "review"), ("cancelled", "events")):
            for digest in (None, "F" * 64):
                with self.subTest(location=location, digest=digest):
                    envelope = vector(f"v6-review-{stem}")
                    record = envelope["record"]
                    member = record["review"] if location == "review" else record["events"][-1]
                    if digest is None:
                        del member["decision_sha256"]
                    else:
                        member["decision_sha256"] = digest
                    with self.assertRaises(DecisionError) as error:
                        replay(rehash_record(envelope))
                    self.assertNotIsInstance(error.exception, RecordMismatch)
                    self.assertIn("decision_sha256", str(error.exception))

    def test_legacy_reviews_keep_original_replay_rules(self):
        for version in range(1, 6):
            with self.subTest(version=version):
                kind = "approved-by-proposer" if version == 2 else "approved-executed"
                envelope = vector(f"v{version}-review-{kind}")
                record = envelope["record"]
                self.assertTrue(replay(envelope)["valid"])
                self.assertNotIn("decision_sha256", record["review"])
                record["events"][1]["at"] = record["review"]["at"] = EARLIER
                self.assertTrue(replay(rehash_record(envelope))["valid"])


class RecordV6StoreTests(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(TemporaryDirectory())
        self.db = Path(directory) / "tickets.sqlite3"
        self.store = self.enterContext(TicketStore(self.db))
        self.ticket = self.store.create_ticket("T-100", "intake")
        self.policy = RoutingPolicy("policy-1", ("engineering",), ("engineering",), ("bob",))
        self.proposal = Recommendation("reassign_ticket", "T-100", "engineering", 0.95, "fixture", "q1")

    def submit(self):
        with patch("decisioncontrol.store._now", return_value=SUBMITTED):
            return self.store.submit(self.proposal, self.policy, proposed_by="alice")

    def test_copy_of_reviewer_action_to_another_decision_is_rejected(self):
        second = self.submit()
        for operation in (self.store.approve, self.store.reject, self.store.cancel):
            first = self.submit()
            with self.subTest(operation=operation.__name__):
                with patch("decisioncontrol.store._now", return_value=REVIEWED):
                    acted = operation(first["id"], "bob", "checked")
                self.assertTrue(replay(export_record(acted))["valid"])
                graft = {**second, "status": acted["status"], "review": acted["review"], "events": acted["events"]}
                with self.assertRaisesRegex(RecordMismatch, "decision_sha256 does not match"):
                    replay(rehash_record({"record": graft}))

    def test_a_backward_clock_leaves_decision_and_ticket_unchanged(self):
        pending = self.submit()
        for method in (self.store.approve, self.store.reject, self.store.cancel):
            with self.subTest(operation=method.__name__), patch("decisioncontrol.store._now", return_value=EARLIER):
                with self.assertRaisesRegex(StateError, "Clock time precedes"):
                    method(pending["id"], "bob", "checked")
                self.assertEqual(self.store.get(pending["id"]), pending)
        with patch("decisioncontrol.store._now", return_value=REVIEWED):
            approved = self.store.approve(pending["id"], "bob", "checked")
        with patch("decisioncontrol.store._now", return_value=SUBMITTED):
            self.assertEqual(self.store.approve(pending["id"], "bob", "checked"), approved)
            with self.assertRaisesRegex(StateError, "Clock time precedes"):
                self.store.execute(pending["id"])
        self.assertEqual(self.store.get(pending["id"]), approved)
        self.assertEqual(self.store.get_ticket(self.ticket.id), self.ticket)
        with patch("decisioncontrol.store._now", return_value=REVIEWED):
            self.assertEqual(self.store.execute(pending["id"])["status"], "EXECUTED")

    def test_existing_schema_five_row_can_be_reviewed_and_executed(self):
        record = vector("v5-review-pending")["record"]
        with closing(sqlite3.connect(self.db)) as connection, connection:
            connection.execute("INSERT INTO decisions (id, created_at, status, record) VALUES (?, ?, ?, ?)",
                               (record["id"], record["created_at"], record["status"], json.dumps(record)))
        with patch("decisioncontrol.store._now", return_value=EARLIER):
            approved = self.store.approve(record["id"], "bob", "legacy row")
            executed = self.store.execute(record["id"])
        self.assertEqual(executed["schema_version"], 5)
        self.assertNotIn("decision_sha256", approved["review"])
        self.assertEqual(replay(export_record(executed))["status"], "EXECUTED")
