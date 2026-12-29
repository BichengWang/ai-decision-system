# P-040 stored-relation comparator

Question: On frozen E2 cases, does replay's gain over the stronger schema come
from recomputing, or only from checking more relations?

## Design

- Cohort: all generated `gate`, `answer`, `jevEvaluation` cases in `baseline.json`,
  including originals and re-exports. Require exact-byte `candidate_sha256`
  agreement with `results/cases.jsonl` (the existing sorted-file digest for
  directories), matching labels and the complete ID set. Add all valid conformance
  vectors of these families as false-rejection controls; exclude development cases.
- Exclude `control` and `policyEvaluation`: their lifecycle, external-policy and
  policy-evaluation relations need a separate specification. Control records stay
  a stated limitation; P-040 cannot explain replay's gain on them.
- Apply the same strict hash + schema baseline as the stronger schema, including
  downgrade schemas, then these rules. Baseline rejection stops rule checking.
  Inherited hashing is not a stored-relation rule.
- Require a clean input checkout at `e4ca2fff5fb5aa5cb276c689de4899da0a9c63b3`;
  fingerprint runner, rules, protocol, manifest and archive. Use archived replay
  exits on matching bytes: 0 accepts, 1/2 reject; do not rerun replay. Valid
  conformance controls absent from the archive use their labelled manifest exit.
  A later merged-revision run needs a new dated pin; never rewrite E2.

## STORED-RELATION rules

A rule compares values already stored in the document(s): equality, membership,
ordering, thresholds, boolean implications between stored fields, and
counts/lengths. It never derives a statistic, probability, metric, aggregate or
decision by arithmetic (a sign change is not arithmetic here), parses embedded raw model text, or calls the packages.
Counting rows meeting a stored predicate is allowed; summing, dividing,
normalizing, fitting and re-scoring are not. Defaults are fixed contract constants.
All applicable rules must pass; no other relations are tested.

1. **G1 — copied gate context.** `/experiment` equals `/input/experiment`
   (default `"unnamed"`); `/policy` equals `/input/policy` with defaults alpha .05,
   srm_alpha .001, power .8. `/sample_ratio/{control_units,treatment_units}`
   copy `/input/arms/{control,treatment}/units`; its `expected_treatment_share`
   copies `/input/assignment/expected_treatment_share` (default .5).
   `/sequential` exists iff `/policy/sequential` does; their `planned_units`
   agree. `/metrics/*/mde_basis` names current-look iff sequential, otherwise fixed-horizon.
2. **G2 — gate metric binding.** `/metrics/*/metric` uniquely covers
   `/input/metrics` keys; exactly one row has `role=primary`. Each row's
   `role,type,direction` and guardrail `margin` equal its input specification.
3. **G3 — gate input relations.** `/input/arms/*/metrics` keys equal the declared
   `/input/metrics` keys; proportion `successes <= units` in each arm; each
   metric has `covariate` in both arms or neither. Only control/treatment arms are read.
4. **G4 — stored SRM threshold.** `/sample_ratio/pass` iff its `p_value >= /policy/srm_alpha`.
5. **G5 — stored gate bounds.** Each `/metrics/*` has `se,mde,z >= 0`,
   `improvement` equal to `diff` up to the sign its `direction` sets, and
   `improvement_bounds[0] <= improvement <= improvement_bounds[1]`. `status` is
   INCONCLUSIVE at `se=0`. Otherwise a primary is IMPROVED for lower bound > 0,
   DEGRADED for upper bound < 0, else INCONCLUSIVE; a guardrail is BREACH for upper
   bound < 0 and improvement < -`margin`, NON_INFERIOR for lower bound > -`margin`,
   else INCONCLUSIVE. No bounds are recomputed.
6. **G6 — gate disposition.** Read `/sample_ratio/pass`, `/metrics/*/{role,status}`
   and `/decision`: failed SRM iff INVALID; otherwise any primary DEGRADED or
   guardrail BREACH means ROLLBACK; otherwise primary IMPROVED and all guardrails
   NON_INFERIOR means SHIP; otherwise HOLD.
7. **G7 — gate reasons.** `/reasons` lists, in order, exactly the reasons that
   `/decision`, the stored statuses, a completed sequential plan and a differing
   `/input/source/reading` call for. Numbers printed inside a reason are not checked.
8. **A1 — answer metadata.** `/id` equals `/response/id` (default null), `/model`
   equals a present `/response/model`, `/usage` equals `/response/usage` (default {}).
9. **A2 — answer coverage.** `/answers` and `/questions` keys agree; every answer's
   `type` equals its question's `type`, except refusal is allowed for any question.
10. **A3 — choice membership.** `/answers/*/{choice,probabilities}` labels belong
   to a choice question's `/questions/*/criteria` map. A partial probability map is allowed.
11. **A4 — score structure.** `/answers/*/levels` equals its question's `criteria`;
    `level` belongs to levels, `probabilities` has the same length, and `score`
    lies between 0 and the last level's index. No rounded level or weighted score is derived.
12. **A5 — explicit response copies.** For already structured `/response/answers`
    maps, match by question key; for arrays, match `name`. For non-refused
    `/answers/*`, compare a present explicit noul value (first non-null of
    `noul,probability,predicate,value`), choice (`choice,value,label`), or `score`
    with the corresponding typed answer. Absent entries/values impose no rule;
    no distribution conversion, refusal inference or embedded text parsing occurs.
13. **E1 — evaluation headers.** `evaluation.json`'s `schema_version,source`
    equal `provenance.json`'s `schema_version,response_mode`;
    `produced_by.version=jevdecision_version`. If the nonempty string `model`
    fields of `responses.jsonl` responses are present and all equal, the report's
    `model` equals that value. Mixed/absent models impose no model relation.
14. **E2 — evaluation identities.** `cases.jsonl` IDs are nonempty strings and
    unique; `responses.jsonl` IDs and report `errors[].id` are unique. Response
    IDs belong to cases; the report's `errors` equal the ordered cases carrying
    `error`, projected to `id,error`.
15. **E3 — stored counts.** Report `cases` equals cases-row count; `answered`
    equals count without `error`; each report question's `n` equals count of
    cases containing that question, and `refusals` equals count with `refused=true`.
16. **E4 — evaluation labels.** Report question keys/types equal `questions.json`.
    Each case question belongs to that map; `expected` and non-refused `predicted`
    belong to criteria (boolean for noul); `correct` iff expected equals predicted.
    Noul predicted iff stored `probability >= .5`. A refused result has null
    predicted/probability and false correct. Read only case result fields, not raw responses.
17. **E5 — requirement binding.** Each report `requirements[]` value equals its
    named report question metric, or report `error_rate` (missing metric -> null).
    Unique `check,bound` pairs and their `limit` exactly cover retained
    `requirements.json`'s question metric bounds plus `max_error_rate` (default 0).
    No requirements input means {}. No metric is computed.
18. **E6 — requirement thresholds.** For each report requirement, `pass` iff
    `value` is non-null and meets its stored `bound,limit` (min >=, max <=).
19. **E7 — evaluation status.** Read report `requirements[].{check,pass},status`:
    any failed check means FAIL; otherwise a non-error_rate check means PASS;
    otherwise UNGATED.
20. **E8 — calibration relations (schema 3 only).** Report calibration `method`
    equals `calibration.json`'s method; `sha256` equals provenance's calibration
    output hash; role is fitted iff provenance's calibration input is null.
    Applied input/output hashes agree and fitted case IDs exclude current cases.
    Calibration question names/types belong to `questions.json`, `positives <= n`;
    isotonic `map.x,map.y` have equal lengths, x strictly increases and y never
    decreases. No map is fitted or applied.

## Outputs and interpretation

Print JSON with per-case digest, truth, family, class, baseline, failed rule IDs,
archived stronger-schema outcome and replay exit. Pair **comparator-only /
replay-only / both / neither** rejections by family and rewrite class, separating
generated and valid conformance cohorts. Report valid records wrongly rejected;
errors are outside paired denominators and detections. Flag byte/cohort mismatch,
baseline parity changes, false rejection or execution error (exit 1); usage or an
unclean/unpinned checkout exits 2. Leave the archive untouched.

Replay-only rejections are attributable to recomputation relative to THIS rule
set. What replay checks and no rule does: `control`, `treatment`, `diff`, `se`, the
bounds, `z`, `mde`, covariate adjustment, `p_value` and numbers inside reasons in a
gate; response parsing and the nearest level in an answer; and every metric, error
rate and fitted calibration map in an evaluation.
If the comparator matches replay without false rejections, the paper's gain on
this cohort is extra checking. Comparator-only means a replay gap or overly strict
rule; both means shared detection; neither means a remaining miss. False rejections
and errors must accompany the comparison.

At writing, E2 replay outcomes were already published; the comparator had not
been run on any generated or development case. The project wrote these rules with
knowledge of the verifiers. This bounds rather than settles the question; it is
not an independent, blind or exhaustive comparator, and excludes control records.
