# Rewrites by a writer who holds the signing key

Question: When a detached signature can be recomputed, which rewrites do replay, a
metadata receipt and a witness log still reject?

E2 re-signs one fixed edit per family and never a transfer, an omission or a
downgrade. E3 copies the review binding instead of recomputing it. This study
fills both gaps and checks the version floor from #355. E1, E2 and E3 stay frozen.

## Cohorts

**A. Re-signed E2 cases.** The 48 generated cases of classes `valid-value`,
`targeted`, `approval-transfer`, `omission` and `version-downgrade`. Re-signing
changes only the detached signature: it now accepts by construction, and every
other check reads the same bytes. So these outcomes are E2's archived ones, read
again without the signature. Nothing is rerun, and the result is known in advance.

**B. Every edited field.** All 4,214 resealed edits of E1, at
`56cdcd0f6a7c4e5c0cd09e449e39d9abb4811c76`, with hash + schema, replay, receipt
and, for action records, the witness. The reference is the unedited vector. No
field is sampled: every leaf that E1 edits is covered, more than the 20 fields per
type that the plan asked for. Two receipts are compared:

- *E2's receipt*, with the projection of each family in `baseline.json`;
- *with policy digests*: the same, plus `/record/policy_sha256` and
  `/record/external_policy_sha256` for action records that have them (schema 3 and
  later, and schema 5). Resealing recomputes these digests, so an edited policy
  changes them. Policy evaluations store the policy without a digest of its own.

**C. Schema 6, binding recomputed.** For each fixed index: original, re-export,
approval transfer, backward approval time, omitted execution and changed note
(24 cases), built as in E3 but with `/record/review/decision_sha256` computed from
the candidate itself. The transfer's reference is the pending record of the
alternate decision. Verifier: `0b7c825a316435f2d7933558c6489b089960e8e7`, as in E3.

**D. Version floor.** The 80 generated gate and action cases, replayed at
`9b68deffefc85844cb298ac31deb101d19a23d25` with and without `--min-schema-version` (3 for
gates, 5 for action records, the versions of the originals).

## Outputs and interpretation

Counts of rejections by each check and by none, per cohort, family and class. For
B, also the edits that hash + schema and replay both accept (735 in the archive),
by whether a receipt or the witness rejects them, and one row for each.

- A and C: if neither the receipt nor the witness rejects a re-signed transfer or
  omission, the paper withdraws the claim that they matter there.
- B: edits that no check rejects are what a key holder can change unnoticed.
- D: the floor works if the eight downgrades exit 2 and no other case changes.

The run counts only if B reproduces E1's archived counts for every record type, C's
valid cases pass every check, and D without a floor reproduces E2's archived exits.
Any mismatch or execution error exits 1.

## Limits

A receipt rejects exactly the changes inside its projection, and the witness those
to event names, times, order and the decision identifier. B measures how much of
these records that covers; it is not a detection rate. The witness and the receipts
are synthetic and are built from the unedited record. All records are the
project's own.

## Run

From `scripts/conformance`, in a full clone, with a Python that has none of the
three packages' external tools (OPA, Cedar, cosign) on `/usr/bin:/bin`:

```sh
node rewrite-study/compare-keyholder.mjs PYTHON > keyholder.json
```

The runner clones the three pinned revisions into a temporary directory.
