# P-040 follow-up: the stored-relation rules on E1's single-leaf edits

Question: On E1's resealed edits, how many of replay's extra rejections do the
frozen stored-relation rules also make, and which edits does only replay reject?

## Why a second run

On the generated E2 cases ([`results/comparator.json`](results/comparator.json))
the rules reject every gate, answer and answer-evaluation case that replay
rejects, with no false rejection. E2 edits one fixed field per family, so that
result says little about other fields. E1 edits every leaf once.

## Design

- Cohort: every `resealed` edit of the valid gate, answer and Jev evaluation
  vectors at `56cdcd0f6a7c4e5c0cd09e449e39d9abb4811c76`, the revision of
  [`../results/results.json`](../results/results.json), as `checks/evaluate.mjs`
  enumerates them: 1,783 of E1's 4,214 edits. Add the 23 re-serialized, unedited
  vectors as false-rejection controls. Decision Control records and policy
  evaluations stay out, as in [the comparator protocol](COMPARATOR_PROTOCOL.md).
- Rules: G1-G7, A1-A5 and E1-E8 in `checks/rewrite-rules.mjs`, byte for byte as
  frozen in #356. No rule is added, dropped or changed after seeing a result.
- Each edited record gets the strict hash + schema baseline first, then the
  rules if the baseline accepts, then the package verifier installed from the
  pinned checkout, with OPA, Cedar and cosign absent. A rule that throws is an
  error and leaves the denominators.
- E1 archived counts, not one row per edit, so replay is rerun. The run counts
  only if every record type reproduces its archived edits, detections and four
  baseline-by-verifier cells.

## Outputs and interpretation

One row per edit: vector, field, baseline, failed rules and replay exit. Pairs
**comparator-only / replay-only / both / neither**, by record type and by field,
with replay-only split by exit code: 1 means the evidence disagrees, 2 means the
package's own input checks refused the record.

The denominator is the edits that the baseline accepts and replay rejects: 1,181
in the archive. Replay-only edits with exit 1 are what recomputing adds to this
rule set. If they are at most 5% of the denominator, the gain is extra checking
on this corpus too. Otherwise the share is reported with the fields it comes from.
Comparator-only edits are a replay gap or an overly strict rule, and are listed.

Expected, from the comparator protocol's own list: replay-only edits in arm
counts and moments, `diff`, `se`, bounds, `z`, `mde`, `p_value`, model text and
its parsed answers, and evaluation metrics.

## Limits

When this was written, E1's totals by replay and the E2 comparison were known;
no rule had been run on an E1 edit. The rules' author knew the verifiers. Each
edit changes one leaf by a fixed step (a float by 0.125), which ordering and
threshold rules catch more easily than a small change. Counts depend on how many
leaves a record type has, so the share describes this corpus and is not a rate.

## Run

From `scripts/conformance`:

```sh
python3 -m venv VENV
VENV/bin/pip install --no-deps -e PINNED_CHECKOUT/ai-workflows/experiment-gate \
  -e PINNED_CHECKOUT/ai-workflows/decision-control -e PINNED_CHECKOUT/ai-workflows/jev-decision
node rewrite-study/compare-edits.mjs PINNED_CHECKOUT VENV/bin > edits.json
```

Exit 1 flags an archive mismatch, a rejected control or an execution error; exit
2 means the comparison could not run.

## Deviation

2026-12-29, after the first run: the runner flagged the six files that E1's sweep
also leaves out (`questions.json` and `requirements.json`, which are not in compact
sorted form) and exited 1. It now compares that list with the archive's instead.
No count, rule or pairing changed.
