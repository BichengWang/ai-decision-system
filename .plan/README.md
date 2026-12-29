# ai-decision-system plan: re-verifiable records for AI go/no-go decisions

Status: refreshed 2026-12-17, `main` 6c46f8e [2026-11-07: ded9047; 2026-10-28: 38c4711; 2026-10-25: 97735ec; 2026-10-19 snapshot: 726ff04];
model-coverage proposals added 2026-10-22, extended 2026-10-27 ([Model coverage](#model-coverage)); research-track
proposals added 2026-12-15, extended 2026-12-16 and 2026-12-17 ([Next steps](#next-steps-2026-12-16)). Owner:
Bicheng Wang. This directory is the source of truth for
direction and the delivery queue. Change
[`decisions.md`](decisions.md) first when direction changes. RELIA's own
[roadmap](../ai-workflows/ai-decision-reliability/docs/ROADMAP.md) stays
authoritative for RELIA's research and release milestones.

| File | Contents |
| --- | --- |
| [`decisions.md`](decisions.md) | Direction decisions (adopted and proposed), date, reason and what would reopen them |
| [`phase-0-ship-0.1.md`](phase-0-ship-0.1.md) | 2026-10-19 → 2026-11-01: packages on PyPI, every record verifiable, repository cleaned up |
| [`phase-1-records-spec.md`](phase-1-records-spec.md) | 2026-11-02 → 2026-12-13: schemas, conformance vectors, signed records, statistics cross-check, 0.2.0 |
| [`phase-2-bridges.md`](phase-2-bridges.md) | 2026-12-14 → 2027-02-28: importers for GrowthBook, OPA/Cedar and LangGraph; launch; first pilot |
| [`phase-3-external-evidence.md`](phase-3-external-evidence.md) | 2027-03-01 → 2027-05-31: unaffiliated reproduction, pilot record, regulatory mapping, preprint |

Plan IDs (`P-0NN`) are stable across phases. The [continual delivery task](../docs/CONTINUAL_DELIVERY.md)
turns `agent` rows of the active phase into `continual-ready` issues carrying the
Plan ID, and searches for that ID before creating anything.

## Next steps (2026-12-16)

Where things stand after Bench2Evidence, and the queue to the next submission. Four new
rows (P-039 to P-042) are **proposed** in [`decisions.md`](decisions.md) and sit in no
phase, so the delivery task opens no issue for them until the owner adopts them.

1. **Phase 1 ended on 2026-12-13 without its release.** Schemas, vectors, signing, the
   Node checker and the bridges are on `main`; 0.2.0 still waits on Zenodo (P-020) and
   the owner's release (P-023), and the launch (P-024) and reproduction (P-029) wait on it.
2. **Bench2Evidence did not accept the P-037 paper (decision 2026-12-14).** The reviews
   found it relevant and raised four gaps, paraphrased here:
   - every case is authored by the project and synthetic;
   - the stronger schema may be too weak a comparator, so replay's gain may come from
     its extra checks rather than from recomputation;
   - the schema 6 cases were the ones that motivated schema 6;
   - the work compares known mechanisms rather than adding a technique.

   P-040 answers the second gap only for gate and Jev records; for control records,
   where E3 ran, it stays a stated limitation. P-041 measures one more known mechanism;
   it does not answer the fourth. The next paper (P-042) states the first, third and
   fourth as limitations, keeps the evidence-audit table and the negative E2 results the
   reviewers praised, and adds the worked example they asked for. (E1 is the
   single-field sweep, E2 the rewrite baseline, E3 the matched schema 6 comparison.)
3. **The version floor closed the last P-038 gap (P-039, #355).** With
   `--min-schema-version`, the eight E2 version-downgrade cases exit 2.
4. **Hygiene:** #351 fixed the 7 soupsieve alerts on 2026-12-17 (P-019); none are open.

**Queue (2026-12-16).** What one agent and the owner can finish before AIF with what
exists today, plus open owner actions; checked against the repository on 2026-12-16 and
2026-12-17. Dec 24 – Jan 1 is a holiday week: owner actions that block agent work are
due before it, and nothing is due inside it.

| # | Plan ID | Action | Why now | Owner | By |
| --- | --- | --- | --- | --- | --- |
| 1 | – | Owner action: adopt or reject the three proposals dated 2026-12-15 and 2026-12-16 in [`decisions.md`](decisions.md) | Agent work on P-039 to P-041 merges only after adoption | owner | 2026-12-18 |
| 2 | P-019 | Upgrade soupsieve to clear the alerts | 7 alerts, 4 high | agent | Done 2026-12-17 (#351) |
| 3 | P-037 | Record the outcome in `docs/paper/README.md` | Bookkeeping left from the decision | agent | Done 2026-12-19 |
| 4 | P-041 | Owner action: signed or hash-only log, and who holds its heads | Needed before the protocol | owner | 2026-12-18 |
| 5 | P-023 | Re-run the release rehearsal and record the commit | The tag goes on top of it; re-run once more before tagging if the hold ends on 2027-01-05 | agent | 2026-12-21 |
| 6 | P-040 | Freeze the rule-comparator protocol | The E2 run needs it | agent drafts; owner approves | Done 2026-12-28 (#356) |
| 7 | P-039 | Version floor code and unit tests | The fix P-038 promised | agent | Done 2026-12-28 (#355) |
| 8 | P-020, P-023 | Owner action: enable Zenodo; release 0.2.0 | Blocks the launch and the reproduction | owner | 2026-12-23 |
| 9 | P-042 | Owner action: check AIF's anonymity and dual-submission rules | Drafting starts 2027-01-04 | owner | Read 2026-12-24 (Venues note below) |
| 10 | P-039, P-040 | Pinned runs on E2 | Results for the paper | agent | Done 2026-12-29 ([results](../scripts/conformance/README.md#stored-relation-comparator-p-040)) |
| 11 | P-012, P-021, P-022 | Owner actions left from phases 0 and 1 (P-012 is in [phase 1](phase-1-records-spec.md)): the `SECURITY.md` key text, the delivery task, RELIA's new date | Open since 2026-10-19 | owner | 2027-01-08 |
| 12 | P-041 | Witness log, with its cost | The one rewrite only a held log catches | agent | 2027-01-22 |
| 13 | P-042 | AIF short paper | Carries the review answers | agent drafts; owner submits | abstract 2027-02-05, paper 2027-02-12 |

Notes, checked 2026-12-16 and 2026-12-17:

- **Release order.** The owner tags the three components on one changelog commit
  directly on top of the rehearsed commit (`release.py prepare` makes no commits).
  Nothing else merges in between, and P-039 to P-041 merge after the tag, so 0.2.0 does
  not carry the version floor. If there is no tag by 2027-01-05, the hold ends: P-039,
  the P-040 protocol and later P-041 merge as they are ready, each with its changelog
  entry, and the agent re-runs the rehearsal once before the owner tags.
- **Pinned runs.** The E2 harness runs only at its pinned commit, and `main` is
  squash-merged, so P-039 and P-040 run through new pinned scripts on merged `main`
  commits, as E3 did. Their results are new dated results; E2 is not edited.
- **P-041 background.** In E2 the receipt and signature already caught the 4 omissions
  (which keep a prefix; replay caught 0 of 4), and replay rejects a dropped middle event. A one-off check on 2026-12-17 found that
  schema 6 replay accepts a record with `EXECUTED` moved later; P-041's pinned script
  is the committed evidence. No C2SP checkpoints: their Ed25519 signatures need more
  than the Python standard library.
- **Launch.** If 0.2.0 is not on PyPI by 2027-01-05, the owner moves the launch (P-024).
- **Venues.** WASST (2027-01-04) is skipped. If P-041 is not ready by 2027-01-22, the
  AIF paper goes ahead without it. Agents in the Wild @ ICLR 2027 (2027-02-01,
  non-archival) is optional, if AIF's rules allow it. They do: [AIF's call](https://aiforensicsworkshop.com/)
  (read 2026-12-24) bars simultaneous submission only "to another venue with
  proceedings or a journal", and requires authors to "clearly document any overlap"
  with simultaneously submitted papers. Its artifact repositories must be anonymized,
  "including account names, repository names and comments", and not updated after the
  deadline; arXiv preprints are allowed. Sending to both is the owner's call.

## Identity

> A decision record carries the inputs and frozen rules needed for a third party
> to recompute an AI-assisted go/no-go decision offline, and says exactly what it
> does not prove. This repository defines those records and ships small,
> standard-library reference tools that produce and verify them at three
> decision points: a typed model answer, a policy-gated action with human
> approval, and an experiment promotion. RELIA is the human-gated reference for
> model release.

The identity is unchanged from the README. What changes is the emphasis: from
"three packages" to "a record format with reference verifiers", because the gap
is the record, not another platform.

- **Nobody else ships the replayable decision itself.** OPA decision logs carry
  input, result and bundle revision but are neither signed nor hash-chained, and
  fields can be masked ([OPA docs](https://www.openpolicyagent.org/docs/management-decision-logs)).
  MLflow approvals are mutable tags and aliases ([MLflow docs](https://mlflow.org/docs/latest/ml/model-registry/)).
  in-toto's verification summary predicate "does not include information for
  reproducing the verification result" ([SVR](https://github.com/in-toto/attestation/blob/main/spec/predicates/svr.md)).
  LangGraph approvals are checkpointed state, not evidence ([interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts)).
- **Logging duties exist, formats don't.** EU AI Act Article 12 requires
  automatic event logs for high-risk systems without prescribing a format;
  Articles 19(1) and 26(6) require providers and deployers to keep the logs under
  their control for at least six months unless other law provides otherwise.
  Regulation (EU) 2026/1744 moved the application of Chapter III Sections 1 to 3
  to 2 December 2027 for Annex III high-risk systems and 2 August 2028 for Annex I
  (confirmed on EUR-Lex on 2026-10-19: [consolidated text](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02024R1689-20260727),
  [Regulation (EU) 2026/1744](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32026R1744)).
  ISO/IEC 42001 has a control A.6.2.8, "AI system recording of event logs"; its
  text is paywalled and was not reviewed. None of this makes our records compliance
  evidence; it makes "which inputs and which rules produced this decision" a question
  auditors will ask. See the [regulatory mapping](../docs/REGULATORY_MAPPING.md).
- **So we complement, not compete.** Signing and transport come from in-toto and
  Sigstore, policy from OPA or Cedar, statistics from the experiment platform,
  workflow from LangGraph. Our part is the record and its verifier.

## Where we start

| Fact | Value (2026-10-19 snapshot; dated 2026-10-25, 2026-10-28, 2026-11-07, 2026-12-13 and 2026-12-17 refreshes below; old values in brackets where they changed) |
| --- | --- |
| Packages | `expgate`, `jevdecision`, `decisioncontrol` 0.1.0 tagged and GitHub-released 2026-10-13 (PR #224); `main` carries unreleased work for 0.2.0 (see [Completed](#completed)); version 0.2.0 is prepared (#263) but not dated, tagged or published. Source lines (`wc -l` of each package's `.py` files): 903 / 1,592 / 1,180 at the 0.1.0 tags, 2,047 / 3,098 / 2,634 on `main` 6c46f8e [2,045 / 3,091 / 2,565 on ded9047; 2,045 / 2,563 / 2,562 on 726ff04; Jev grew with calibration, #293; decision-control with record schema 6, #336]. Tests, `python3 -m unittest discover -s tests`, 2026-12-13 on Python 3.12.12: 211 / 214 / 268 run with 6 / 2 / 29 skipped, 0 failed [2026-11-07 on Python 3.15.0: 208 / 210 / 253 run with 6 / 2 / 27 skipped; before that 208 / 189 / 240 with 6 / 2 / 25 skipped; 76 / 105 / 98 at 0.1.0]. The skips are tests that need dev-only dependencies (`jsonschema`, `langgraph`, `opa`, `cedar`), which CI installs |
| PyPI | All three 0.1.0 packages are published: [expgate](https://pypi.org/project/expgate/0.1.0/), [decisioncontrol](https://pypi.org/project/decisioncontrol/0.1.0/) and [jevdecision](https://pypi.org/project/jevdecision/0.1.0/). Owner-approved tag-scoped `release.yml` dispatches uploaded wheels and sdists on 2026-10-19 PDT (2026-10-20T05:29Z for expgate; 05:32Z for the other two). Every file has a trusted-publishing attestation naming `BichengWang/ai-decision-system`, `release.yml`, environment `pypi`. A clean Python 3.11 venv installed all three pinned versions and ran the root quickstart from the 0.1.0 tags; 0.2.0 remains unreleased |
| Verifiers | Every record type has a record-only verifier with tamper tests: `experiment-gate-verify`, `jev-decision-verify` (answer records and `--evaluation DIR`, #246) and `decision-control replay` / `replay-evaluation` [Jev had none, so P-009 held for two of three packages]. Each takes `--require-signature` (#253, #255, #256). Conformance vectors: 190 on 2026-12-13: expgate 38, Jev 33, decision-control 119; record schema 6 added 2 valid, 2 tampered and 1 invalid (#336); `conformance (node)` last ran on `main` at 2f1a8d2, after #336, and passed [185 (56 valid, 64 tampered, 65 invalid) on 2026-11-07, decision-control 114; 180 and Jev 28 on 2026-10-28, before the five Jev calibration vectors; 176 and 110 on 2026-10-19; #268 added four invalid decision-control vectors]. `cd scripts/conformance && npm ci && node verify.mjs` reported `3 manifests, 190 vectors, 328 checks, 0 failures` on 2026-12-17 on 6c46f8e [2026-11-07 on ded9047: `3 manifests, 185 vectors, 319 checks, 0 failures`, also on 2026-10-29; 180 vectors, 283 checks on 2026-10-28; 176 vectors, 279 checks on 2026-10-19] |
| Canonical form | Adopted 2026-10-19 and implemented: RFC 8785 (JCS) digests in expgate `decision.json` schema 3, Jev answer record schema 2 and decision-control record schemas 4 and 5 and `evaluation.json` schema 2 (#246, #248, #250, #257). Each package carries a standard-library `jcs.py` tested against shared RFC 8785 vectors, and the Node checker recomputes every valid vector's digest without Python (#249). Versions that were verifiable before keep their original canonicalization and still verify (expgate decision schema 2; decision-control records 1–3 and `evaluation.json` 1). Jev answer schema 1 and expgate decision schema 1 stay readable but unverifiable (exit 2). Jev `evaluation.json` and `provenance.json` have no canonical form; provenance pins exact file bytes. Derived floats compare at a relative 1e-9 in expgate verification and Jev re-scoring (decisions.md); decision-control compares exactly because it uses no libm function |
| RELIA | Candidate 0.1.5, spec 0.1.3, 1,098 source lines, 38 tests (38 passed on 2026-10-19); unreleased and human-gated. Its roadmap's September 2026 FTC comment (docket FTC-2026-1057, closed 2026-09-25) was filed as regulations.gov document FTC-2026-1057-0650 (received 2026-08-29, posted 2026-08-31) on the owner's confirmation and recorded in the RELIA roadmap by #242; it does not contain the technical description the roadmap planned. Initial release anchor set by the owner: 2026-10-28 |
| Workspace | `make workspace-check` passes (7 components, re-run 2026-11-07; 6 before the `conformance` Node component of #249); every workflow on `main` 726ff04 is green, including `conformance (node)`, the three Sigstore attestation jobs and expgate's `golden vectors`. The workflows that ran on `main` ded9047 (Delivery policy, RELIA CI, Research baseline) are green |
| Security | **0 open Dependabot alerts on 2026-12-19**, after #351 fixed the 7 soupsieve alerts (4 high, 3 medium; `uv.lock` and `requirements.txt`) on 2026-12-17 [7 open on 2026-12-13, created 2026-11-13, reopening P-019; 0 open on 2026-11-07, 2026-10-28 and 2026-10-25 after #280 merged]; all 45 alerts created 2026-10-23/24 (pillow 41 on `uv.lock`, certifi 3, opentelemetry-api 1) are `fixed` [45 open earlier on 2026-10-25; 0 on 2026-10-19; 100 on 2026-10-18]. Dependabot's pillow 13.0.0 bump (#276) updated `requirements.txt` only because streamlit 1.66.0 capped pillow below 13 in `uv.lock`. #280 moved `uv.lock` to pillow 13.0.0 / streamlit 1.66.1 / certifi 2026.10.23; `requirements.txt` to certifi 2026.10.23 and opentelemetry-api 1.45.1; dependency floors added. #236 and #244 upgraded or removed the previously vulnerable dependencies of the legacy `src/` workbench, which stays in this repository. Not re-checked: whether CI exercises the airllm 4.0.0 and transformers 5.19.0 bumps |
| Delivery loop | Last `continual-managed` PRs #218–#220 merged 2026-10-12. P-006–P-010 landed in PR #224; P-011–P-013, P-015, P-017–P-019 and P-025–P-028 followed on 2026-10-19 in PRs #234–#262. As of 2026-10-25, issues #238–#241 (created 2026-10-19) are all closed [#238 (P-016 docs) was open]; #238 closed as completed at 2026-10-20T05:43Z (#269) |
| Audience | 2026-12-13: 287 stars, 19 forks, 9 watchers, 0 open issues; one PR from someone other than the owner (#326, a model-name fix) was closed unmerged. [2026-11-07: 440 stars, 26 forks, 10 watchers, 0 open issues; 313 stars on 2026-10-28, 260 on 2026-10-25 and 172 on 2026-10-19; 18 forks and 1 open issue (#238) on 2026-10-19]. Contributors on 2026-11-07: the owner (799 commits [760 on 2026-10-19]) and Dependabot (47 [38]); no issue or PR opened or updated since 2026-10-19 comes from anyone but the owner or Dependabot. Traffic and signal quality below are the 2026-10-18 measurements and were not repeated. Views 2026-10-04 → 17: 360 (163 unique), peak 2026-10-14 at 94 (73 unique); top referrer Google (23 unique) |
| Signal quality | (2026-10-18) 57 of 152 stargazers have 0 followers and at most 2 public repositories; about 33 accounts were under 60 days old when they starred. The 12 forks have 0 stars each and were last pushed 2026-10-09 → 13. Stars are not adoption evidence here |

## What the README looks like at month six

A visitor sees one install line, one verify line, and a table of record types
whose schemas and vectors any language can use. State on 2026-10-19: the table,
the signing line and the bridges line describe code that is on `main` and
unreleased (0.2.0); the `pip install` line installs published 0.1.0 (P-016 done).
Use a source install for the newer features until P-023. "Used by" has no
entries (no user has agreed to be named):

```markdown
pip install expgate jevdecision decisioncontrol   # 0.1.0; features below need 0.2.0/source

| Record | Schema | Verify offline | Vectors |
| --- | --- | --- | --- |
| Experiment promotion | `expgate/schema/decision.v<N>.json` | `experiment-gate-verify decision.json` | valid / tampered / invalid |
| Typed model answer | `jevdecision/schema/answer.v<N>.json` | `jev-decision-verify answer.json` | valid / tampered / invalid |
| Human-approved action | `decisioncontrol/schema/record.v<N>.json` | `decision-control replay --record record.json` | valid / tampered / invalid |

Signed records: in-toto Statement + DSSE; verify with the package or cosign.
Bridges: GrowthBook results → expgate; OPA/Cedar decisions → decision-control;
LangGraph interrupt approvals → decision-control.
Used by: (only entries the user agreed to publish)
```

## Target repository layout

Additions only; packages stay independent with standard-library runtimes. Every
path below exists on `main` as of 2026-10-19.

```text
ai-decision-system/
├── .plan/                                   # this plan
├── ai-workflows/<project>/
│   ├── <package>/schema/<record>.v<N>.json  # P-011, shipped as package data
│   └── conformance/{valid,tampered,invalid}/ # P-011, canonical bytes + digest per vector
├── ai-workflows/experiment-gate/tests/golden/ # P-013, reference-library vectors
├── ai-workflows/experiment-gate/expgate/importers/ # P-025 GrowthBook
├── ai-workflows/decision-control/decisioncontrol/adapters/ # P-015 OPA, Cedar
├── scripts/conformance/                     # P-011, independent Node schema and digest check
└── src/, tests/, root uv.lock               # stay; alerts triaged by P-019
```

## Calendar

Work landed ahead of the original schedule: P-011, P-012, P-013, P-015, P-017,
P-018, P-019, P-025 and P-026 merged on 2026-10-19 (the bars show that real
date; no earlier date is claimed). Targets that remain are for owner-gated items
and are not achieved until the owner acts. 0.2.0 missed its 2026-12-10 target; the
2026-12-16 refresh asks for it by 2026-12-23 (P-020, P-023). P-016 is complete. The
research-track bars are proposals until the owner adopts them.

```mermaid
gantt
  dateFormat YYYY-MM-DD
  axisFormat %b %d
  section Done 2026-10-19
  P-017 Jev verifier                     :done, p017, 2026-10-19, 1d
  P-018 truth pass                       :done, p018, 2026-10-19, 1d
  P-019 workbench alerts                 :done, p019, 2026-10-19, 1d
  P-013 golden vectors                   :done, p013, 2026-10-19, 1d
  P-011 schemas and vectors              :done, p011, 2026-10-19, 1d
  P-012 signed records                   :done, p012, 2026-10-19, 1d
  P-025 GrowthBook importer              :done, p025, 2026-10-19, 1d
  P-015 OPA and Cedar adapters           :done, p015, 2026-10-19, 1d
  P-026 LangGraph approvals              :done, p026, 2026-10-19, 1d
  P-016 PyPI 0.1.0                      :done, p016, 2026-10-19, 1d
  section Owner-gated, open
  P-020 Zenodo integration (owner)       :crit, p020, 2026-10-19, 2026-11-01
  P-020 asked again (owner)              :milestone, 2026-12-23, 0d
  RELIA initial release (owner anchor)   :milestone, 2026-10-28, 0d
  0.2.0 on PyPI (was 2026-12-10)         :milestone, 2026-12-23, 0d
  Launch (owner posts)                   :milestone, 2027-01-12, 0d
  Pilot agreement or dated no-pilot note :milestone, 2027-02-28, 0d
  P-041 log decision (owner)             :milestone, 2026-12-18, 0d
  AIF rules read                         :milestone, done, 2026-12-24, 0d
  P-012, P-021, P-022 owner actions      :milestone, 2027-01-08, 0d
  section Hygiene
  P-023 rehearsal on main                :milestone, 2026-12-21, 0d
  P-019 reopened, soupsieve alerts       :done, p019b, 2026-12-17, 1d
  section Research track (proposed 2026-12-16)
  P-037 outcome in docs/paper            :milestone, done, 2026-12-19, 0d
  P-040 protocol frozen                  :milestone, 2026-12-23, 0d
  P-039 version floor                    :p039, 2026-12-18, 2026-12-23
  P-040 comparator on E2                 :p040, 2027-01-04, 2027-01-08
  Merge hold ends if no tag             :milestone, 2027-01-05, 0d
  P-039 pinned run on merged commit      :milestone, 2027-01-08, 0d
  P-041 protocol committed               :milestone, 2027-01-08, 0d
  P-041 witness log                      :p041, 2027-01-08, 2027-01-22
  section Venues
  P-037 Bench2Evidence decision          :milestone, 2026-12-14, 0d
  P-042 AIF short paper                  :p042, 2027-01-04, 2027-02-12
  Agents in the Wild (optional)          :milestone, 2027-02-01, 0d
  AIF abstract                           :milestone, 2027-02-05, 0d
  AIF paper                              :milestone, 2027-02-12, 0d
  section Phase 3
  Unaffiliated reproduction              :p029, 2027-03-01, 60d
  Pilot record                           :milestone, 2027-05-15, 0d
  Preprint                               :milestone, 2027-05-31, 0d
```

## Success measures

| By | Engineering | External evidence |
| --- | --- | --- |
| 2026-11-01 | `pip install expgate jevdecision decisioncontrol` works in a clean venv; every record type has a record-only verifier; no open critical or high Dependabot alerts | – |
| 2026-12-13 | 0.2.0 on PyPI with schemas, conformance vectors, golden-vector tests and optional signed records; a non-Python validator passes every vector in CI | – |
| 2027-02-28 | GrowthBook, OPA/Cedar and LangGraph bridges released | Launch done; first issue or PR from someone other than the owner; one pilot agreed in writing |
| 2027-05-31 | – | One unaffiliated reproduction recorded; one pilot record (any outcome) published with permission; preprint posted |

Proposed 2026-12-16 for the research track: **by 2027-02-12**, one archival submission
(AIF @ IEEE S&P) that reports the version floor (P-039), the rule-based comparator
(P-040), the witness log with its cost (P-041) unless it slipped past 2027-01-22, and
states its limitations plainly.

Status on 2026-12-16:

- **2026-12-13, engineering:** not met. Everything but the release is on `main`;
  0.2.0 is unpublished (P-020, P-023).
- **2027-02-28:** the bridges are on `main` and unreleased. One PR from someone other
  than the owner arrived (#326) and was closed unmerged; whether it counts is the
  owner's call. No launch and no pilot.
- **2027-05-31:** not started.

Status against these measures on 2026-10-19:

- **2026-11-01, engineering:** all three met. A clean Python 3.11 venv installed
  all three 0.1.0 packages from PyPI and ran the root quickstart from their tag
  source; every record type has a record-only verifier on `main`; no Dependabot
  alert is open (0 open). The Jev record-only verifier ships in 0.2.0, not 0.1.0.
- **2026-12-13, engineering:** schemas, conformance vectors, golden vectors,
  signed records and the non-Python validator (`conformance (node)`) are on
  `main`; **0.2.0 remains unpublished** (P-023; needs P-020 and the owner release).
- **2027-02-28:** the three bridges are on `main` and unreleased. Launch, a first
  outside issue or PR and a pilot agreement are **not met** (none exists; the
  contributors list shows only the owner and Dependabot).
- **2027-05-31:** not started; depends on P-023, P-027 and outside people.

Monthly PyPI downloads (pypistats, without mirrors) and stars are reported in the
quarterly review and never used as targets. A request is not a review, a review
is not use, and interest is not adoption.

## Non-goals

- A hosted service, dashboard or integrated runtime across the packages.
- Executing deployments, merges or ticket actions against external systems.
- Compliance certification or legal opinions; mappings name what a record covers
  and what it does not.
- New decision points before an outside user asks for one.

## Model coverage

Proposed 2026-10-22 and extended 2026-10-27 in [`decisions.md`](decisions.md); nothing below is built
until an outside user asks ([non-goals](#non-goals)). Records follow the go/no-go
decision, not the model family. Four families feed decisions here: generators
(LLMs) propose actions, System One decisioners (Jev, the OpenAI Decisions API)
answer typed questions with probabilities, embedding and ranking models order
candidates, and predictors trained on the operator's own outcomes score cases.
Only the decisioner and the predictor end in a go/no-go themselves; a ranking is
not one. Calibrators and optimizers also end in one. Generative image, audio and
video models (GANs, diffusion), simulators and perception models (OCR, speech,
vision) do not: they produce a proposal, a scenario or the state that a decision
reads. A diffusion policy is the exception, because its sample is the action.

| Model kind | Go/no-go it feeds | Record today | Gap | Plan |
| --- | --- | --- | --- | --- |
| System One decisioner (Jev; OpenAI Decisions with `gpt-6-luna`) | Gate, route, triage | Jev answer record: the raw response is stored and re-parsed | Text only: both APIs accept images, `jevdecision` sends none | On request |
| The decisioner as a reranker (one `Noul` per candidate) | Which candidates pass a probability cutoff | Jev answer record with one question per candidate | `jev-decision-eval` has no per-query NDCG or MRR | On request |
| LLM or agent proposing an action | A tool call that needs approval | decision-control; LangGraph example (P-026) | `Recommendation.model` and `probability` are labels the caller supplies; the LLM output behind them is not in the record | P-034 |
| LLM judge, reward model or guardrail | Release an output or not | Jev answer record when Jev is the judge | No backend for other LLM judges or reward models | On request |
| Calibrator or conformal wrapper over a decisioner or predictor | Answer, abstain or defer to a human | Jev (built 2026-10-29 on the owner's request, unreleased): `jev-decision-eval --fit-calibration isotonic\|platt` writes `calibration.json` with the calibration set's digests and case ids and the fitted map; `--calibration` measures it on held-out cases (`calibrated_*` metrics, which requirements can bound) and `jev-decision-verify` refits or re-applies it. decision-control still abstains below `min_probability` on the probability the caller supplies | No conformal quantile or target coverage. Decision-time application (`jevdecision.calibration.load`) leaves no trace in the answer record, and decision-control does not record which calibration produced the probability it is given. No calibrator for operator-hosted predictors (P-033) | Jev part done; rest on request |
| Model the operator trains and hosts (classifier, regressor, forecaster, uplift model, anomaly detector including GAN or diffusion reconstruction scores) | Approve/decline, flag, threshold, whom to treat | None per decision; RELIA trains this kind only inside its synthetic benchmark | No record, although the score could be recomputed from the model file. An uplift score has no per-case outcome to check against; only an online test (expgate) validates the targeting policy. GAN and diffusion scores need their framework to re-score | P-033 |
| Optimizer or solver (LP, MIP, constraint solver) | Which allocation, schedule or price set | None | A deterministic solve could be recomputed from the inputs, constraints, objective, solver version and seed, none of which is recorded | On request |
| Bandit, RL or diffusion policy | Which offer, price or robot action | None | A sampled action cannot be recomputed without its probability and the random draw; a diffusion policy also needs its noise seed and sampler settings | P-035 |
| Generative image, audio or video model (GAN, diffusion) | None of its own; releasing an output is the judge's decision | Jev answer record when Jev judges a text description; `jevdecision` sends no images | The output digest, seed and sampler settings are not recorded. GPU sampling is not bit-exact across hardware, so replay would check the stored output rather than regenerate it, as Jev re-parses its stored response | Not planned |
| Simulator, world model or synthetic-data generator (including GAN or diffusion) | None per request; feeds offline release gates | RELIA's synthetic benchmark (byte-reproducible in its pinned environment) | Outside RELIA, nothing records the generator version and seed behind a scenario or synthetic dataset | Not planned |
| Perception or extraction model (OCR, speech-to-text, vision) | None; it produces the state a decision reads | Jev answer record stores the state text it was sent | Neither the source document's digest nor the extractor's version is recorded, so replay cannot tell an extraction error from a decision error | Not planned |
| Dedicated reranker, recommender or embedding model | None per request; replacing the model is the decision | expgate (online test) or RELIA's ranking gate (offline) | None | Not planned |

P-033 to P-035 belong to no phase and are not `agent` rows, so the
[delivery task](../docs/CONTINUAL_DELIVERY.md) opens no issue for them. When an
outside user asks, the phase active at that time gets the row.

## Risks

| Risk | Mitigation |
| --- | --- |
| PyPI package-name takeover before first publication | Closed by P-016 on 2026-10-19 PDT: all three 0.1.0 projects are published with active trusted publishers |
| 100 open alerts in a governance repository read as negligence | 0 open on 2026-12-19. Reopened 2026-12-13 with 7 soupsieve alerts (4 high) and closed on 2026-12-17 by #351. Before that: reopened 2026-10-23 with 45 alerts and closed again on 2026-10-25 by #280: 0 open [closed by P-019 (#236, #244): 0 open on 2026-10-19]. A new alert on the workbench is triaged the same way: upgrade or remove the dependency |
| A schema freeze locks in a canonical form other languages cannot reproduce | P-011 vectors carry canonical bytes in RFC 8785 form (adopted 2026-10-19), so another language's canonicalizer can be tested before any schema is published |
| Signed records leak decision metadata to a public transparency log | Keyed (HMAC) signing is the default; Sigstore is opt-in and documented as public |
| Adapters drift into a platform | Importers convert exported files only; no network clients, no services |
| Single maintainer | One phase at a time; exit criteria, not PR counts, define done |
| No outside user appears | Phase 2 outreach is explicit; a dated "no pilot" with the outreach log is published rather than relabeling self-produced runs |
| Live provider spend for Jev fixtures | Owner sets a hard cap before P-014; fixtures are recorded once and replayed |
| A record type is built that nobody asked for | P-033 to P-035 are gated on an outside user and sit in no phase, so the delivery task cannot pick them up ([Model coverage](#model-coverage)) |
| A pilot's decision needs P-033, so its protocol cannot freeze by 2027-02-28 | Offer the existing packages first. If the team's decision is a score from its own model, date the agreement on the decision point by 2027-02-28 and freeze the protocol when P-033 ships; P-032's date moves with it |
| The next venue raises the same objections as Bench2Evidence: synthetic cases, all authored by the project, and a weak comparator | P-040 and P-041 before AIF; the paper states the self-authored limitation plainly; WASST is skipped |
| P-040 absorbs most of replay's gain | Report it: the finding becomes how much recomputation adds over the strongest rule checker, which answers the comparator objection either way |
| Research work keeps pushing the release back, and the launch and the reproduction slip with it | P-020 and P-023 are due 2026-12-23, before any research row merges; P-024 moves explicitly, never silently |
| Close 2026 prior work makes reviewers doubt novelty: tamper-evident agent run capsules ([arXiv 2609.12582](https://arxiv.org/abs/2609.12582)), receiver-attested receipts ([arXiv 2606.04193](https://arxiv.org/abs/2606.04193); both listings read 2026-12-13) and [draft-gilda-audit-agent-audit-record](https://datatracker.ietf.org/doc/draft-gilda-audit-agent-audit-record/), which uses the same in-toto, DSSE and RFC 8785 stack | P-042 positions on re-deriving decisions and on measured checks, including what the witness log adds over signature, receipt and replay (P-041), not on the record format |
| A version floor or new check changes frozen results | Re-runs are recorded as new dated results; frozen E1–E3 outputs stay as published |
| Review text leaks into this public repository | Paraphrase only: no quotes, reviewer identifiers or scores in `.plan/` or `docs/`; AIF's advice on advertising results under review is part of the owner's check in P-042 (by 2026-12-23) |

## Open items

Last updated 2026-12-17. Rows that are drafted, blocked or proposed. Finished rows are
under [Completed](#completed); each phase file carries a status table for every row of
that phase.

| Plan ID | Status | What remains, and who does it |
| --- | --- | --- |
| P-014 | Blocked on owner | Owner supplies `TYPESAFE_API_KEY`, `OPENAI_API_KEY` and a hard spend cap; then the agent records the Jev live fixtures |
| P-019 | **Done 2026-12-17** (#351; reopened 2026-12-13) | soupsieve is 4.1.5 in `uv.lock` and `requirements.txt`; all 7 alerts (4 high) are `fixed`. Its patched releases need Python ≥3.11.5, so the root project's floor rose from 3.11 to 3.11.5; the packages under `ai-workflows/` keep theirs |
| P-020 | Blocked on owner; overdue (still open 2026-12-15) | Owner enables the Zenodo GitHub integration; it was due 2026-11-01 and is asked for by 2026-12-23. On 2026-11-07 the repository has no webhooks, and the Zenodo integration archives releases through one, so it is not enabled. No DOI exists and none is claimed |
| P-021 | Owner decision pending | 2026-10-25: issues #238–#241 are all closed [#239, #240 and #241 were closed; #238 was open]; #238 completed 2026-10-20T05:43Z (#269). Owner decides whether to restart or retire the scheduled delivery task; asked for by 2027-01-08 |
| P-022 | Recorded (#242); owner follow-up pending | Dates are in the RELIA roadmap. The filed comment has no technical content; RELIA's initial release follows RELIA's human-gated process and is not scheduled by this plan. 2026-10-28, the anchor day: no rights clearance, export, reproduction or acceptance record exists, and origin has no `relia-release` branch or `relia/v*` tag. The owner records the slip and the new date in the RELIA roadmap; asked for by 2027-01-08 |
| P-023 | Prepared (#263); blocked on P-020 and owner release; **target 2026-12-10 missed**, asked for by 2026-12-23 | Version 0.2.0 and `## [0.2.0] - Unreleased` changelogs are on `main`; 0.2.0 is not dated, tagged or published. P-016 is done; active PyPI publishers are configured. After enabling Zenodo (P-020), the owner runs `release.py prepare` with the date, tags and approves the `pypi` deployments. Rehearsal 2026-10-28 on `main` 38c4711 (macOS arm64): `release.py check --component` passes for all three; `uv build` sdists and wheels pass `twine check --strict`; one clean Python 3.11 venv installs the three 0.2.0 wheels offline, its console scripts return the manifest exit code for all 180 conformance vectors, and the `packages-0.2.0` outreach demo passes every `expect` line with the local wheel in place of PyPI. The commands in the root and package READMEs and `docs/launch/` ran against those wheels, except live provider calls, `cosign` and `cedar` (flags checked with `--help`); the one doc defect, a Jev live call shown without its key requirement, is fixed. The launch transcripts still show 0.1.0-era record hashes and are replaced from the release's tracking issue, as the [launch checklist](../docs/launch/README.md#before-posting-owner-checklist) says. Rehearsal repeated 2026-11-07 on `main` ded9047 (macOS arm64), because calibration (#293) landed after the first: the same `release.py` and `twine` checks pass; a clean Python 3.11.17 venv with only the three 0.2.0 wheels, installed with `--no-index`, returns the manifest exit code for all 185 vectors; the `packages-0.2.0` demo passes every `expect` line; and the README calibration flow (fit with `isotonic` and `platt`, apply on held-out cases, the leak refusal exiting 2, `jev-decision-verify --evaluation` on every directory) runs from the wheel. The four run hashes in the published calibration post ([outreach log](../docs/launch/README.md#outreach-log); fit and held-out, isotonic and Platt, from 682f382 on Python 3.15) reproduce byte for byte. 2026-12-15: schema 6 (#336) and 190 vectors landed after the last rehearsal, so the agent re-runs it on current `main` before the owner tags |
| P-024 | Drafted, owner action pending | Launch kit in [`docs/launch/`](../docs/launch/README.md) (#261). Owner posts on 2027-01-12 after P-023; no launch draft has been posted. Separately, a five-part progress series went out on Medium and LinkedIn on 2026-10-22 ([outreach log](../docs/launch/README.md#outreach-log)). 2026-12-15: at risk. If 0.2.0 is not on PyPI by 2027-01-05, the owner moves the date and records it |
| P-027 | Drafted, owner action pending | Template in [`docs/PILOT_PROTOCOL.md`](../docs/PILOT_PROTOCOL.md) (#243). Owner recruits a team; none has agreed to anything. Proposed 2026-10-22: outreach opens by asking whether the team makes approve/decline decisions about people or accounts with a model it trains and hosts; a yes leads to P-033 |
| P-028 | Drafted, owner review pending | [`docs/REGULATORY_MAPPING.md`](../docs/REGULATORY_MAPPING.md) (#247, #258). It makes no compliance claim; ISO/IEC 42001 text was not reviewed |
| P-029 | Blocked on owner | Owner recruits an unaffiliated reviewer; needs 0.2.x on PyPI (P-023). Due 2027-04-30 |
| P-030 | Blocked on P-029 and P-032 | Preprint draft needs the reproduction and pilot outcomes. Due 2027-05-31. The workshop draft of P-037 is not this preprint |
| P-031 | Not started, owner | Quarterly review and JOSS gate check |
| P-032 | Blocked on owner | Needs a pilot team (P-027) and its written permission. Due 2027-05-15 |
| P-033 | Proposed 2026-10-22; gated on an outside user | **Record for a score from an operator-hosted model**: features, model-file digest, calibrator, threshold policy, score and decision, with a verifier that recomputes the score ([decisions.md](decisions.md)). Starts when a pilot team (P-027) or an outside issue brings such a decision; a pilot that needs it freezes its protocol only after it ships. Owner recruits; agent builds |
| P-034 | Proposed 2026-10-22; gated on an outside user | **Bind LLM proposals in decision-control**: store the raw tool-call response that produced a `Recommendation` and re-derive the recommendation on replay, as Jev does for its answers. Needs record schema 6; the LangGraph example carries thread ids in the review note because the record has no metadata member. Starts when an outside decision-control user must show which model output produced an action. Agent builds |
| P-035 | Proposed 2026-10-22; gated on an outside user | **Record for a sampled action from a bandit, RL or diffusion policy**: the action probabilities and the random draw (for a diffusion policy, the noise seed and sampler settings), so the choice can be recomputed; logged probabilities would also let expgate approve a policy from off-policy evaluation instead of an online test. The owner's RL-pricing repository can serve as a test bed but is not outside evidence. Agent builds |
| P-036 | Implemented 2026-10-22; owner setup pending | Merged in #273; #285 (2026-10-25) retries announcements not yet posted and pages through discussions. The [trigger](../docs/launch/README.md#trigger) opens the launch's tracking issue once 0.2.0 is on PyPI. Owner creates environment `outreach` (required reviewer), then sets repository variable `OUTREACH_ANNOUNCE=true`; until then the issue is its only output. 2026-11-07: neither exists yet (environments are `copilot`, `github-pages` and `pypi`); the daily runs are green and report `packages-0.2.0` not reached |
| P-037 | **Not accepted at Bench2Evidence (decision 2026-12-14); outcome recorded 2026-12-19** | Submitted 2026-12-08. The four gaps are in [Next steps](#next-steps-2026-12-16). [`docs/paper/README.md`](../docs/paper/README.md#outcome) records the outcome and paraphrases the reviews. The four-page paper stays as the record of what was submitted |
| P-038 | Baseline (#334), schema 6 (#336) and the matched comparison (#341) done; `--min-schema-version` (now P-039; Jev left out) and the venue manuscript (now P-042) remain | **Which check catches which rewrite.** A measured matrix of rewrites (stale and resealed edits, valid-value edits, targeted forgeries, approval grafts, version downgrades, duplicate keys, key-holder re-signing, omission) against checks (hash + schema, a strictest schema, metadata-only receipts, signatures, replay, a witness log), on the conformance vectors and a generated corpus, with every definition committed before its first run. Synthetic fixtures only; no live model. Motivated fixes: decision-control record schema 6 (event times in order, reviews bound to the decision) and `--min-schema-version` in the gate and control verifiers. The matched comparison after schema 6: replay now rejects the four backward approval times that the strict schema 6 check accepts, both reject copied approvals that keep their donor's binding, and the archived outcomes, including four passing downgrades, are unchanged. The baseline and the comparison also appear in the P-037 draft. Targets proposed 2026-12-15 ([decisions.md](decisions.md)): AIF through P-042. Agent builds; owner submits |
| P-039 | **Done 2026-12-29** (#355, pinned run) | **Version floor.** `--min-schema-version N` on `experiment-gate-verify` and `decision-control replay`/`replay-evaluation`; a record below the floor exits 2 ("unsupported" in [`DECISION_RECORDS.md`](../docs/DECISION_RECORDS.md)). Jev is left out: schema 1 answers already exit 2, and its evaluation schemas are modes, not versions. Done when unit tests pass (code by 2026-12-23) and a pinned run on the merged commit shows the eight E2 downgrades exit 2 at floors 3 (gate records) and 5 (control records) while valid originals still exit 0; `replay-evaluation` uses floor 2 against evaluation schemas 1–2 (by 2027-01-08). Agent; Merges after the 0.2.0 tag, or from 2027-01-05 ([release order](#next-steps-2026-12-16)). |
| P-040 | **Done 2026-12-29** (#356, runs on E2 and E1) | **Rule-based comparator.** Does replay's gain come from recomputing or only from checking more? A declarative checker for gate and Jev records that uses stored relations only, never recomputing, runs beside replay on E2. Control and policy-evaluation records are left out, and the paper says so. Done when the protocol is frozen (2026-12-23, owner approves) and the run reports what the checker catches and misses against replay, including valid records it wrongly rejects. Agent; Merges after the 0.2.0 tag, or from 2027-01-05 ([release order](#next-steps-2026-12-16)). Due 2027-01-08 |
| P-041 | Proposed 2026-12-16; queued | **Witness log as a supported check.** Port `witnessAnchor` from the study harness into decision-control: a log written by `store.py` and `replay --witness LOG --witness-head SHA256`, with the head held by someone other than the signer. Done when the protocol is committed (2027-01-08), the port matches the harness's heads, the log rejects the re-timed records that signature, receipt and replay accept, even when the log itself is rebuilt, and storage and verify-time costs are reported. Evidence, not authentication. Agent; owner decides signed or hash-only and who holds the heads by 2026-12-18; after P-039, which edits the same `cli.py`; Merges after the 0.2.0 tag, or from 2027-01-05 ([release order](#next-steps-2026-12-16)). Due 2027-01-22 |
| P-042 | Proposed 2026-12-16; queued | **Next manuscript** for [AIF @ IEEE S&P](https://aiforensicsworkshop.com/) (short format: 6 pages plus 5; abstract 2027-02-05, paper 2027-02-12; call read 2026-12-13). Adds P-039, P-040, P-041 and its cost, a worked record and a pipeline figure; keeps the evidence-audit table and the negative E2 results. States plainly that all cases are synthetic, that the schema 6 cases motivated schema 6 and the witness cases were written for the witness, and that the fourth gap is not answered. Positions on re-deriving decisions, since [draft-gilda-audit-agent-audit-record](https://datatracker.ietf.org/doc/draft-gilda-audit-agent-audit-record/) uses the same format stack (read 2026-12-16). Drafted outside this public repository; cites only an anonymized snapshot. The owner checks AIF's anonymity and dual-submission rules by 2026-12-23, before drafting starts, and registers the abstract. Owner-run row, never a delivery-task issue; agent drafts, owner submits; needs P-039 and P-040 (P-041 if ready) |

## Completed

Dates are America/Los_Angeles (UTC−07:00) calendar days. PRs #234–#263 merged between 2026-10-19T20:18Z and 2026-10-20T01:01Z, which is 13:18 to 18:01 on 2026-10-19 Pacific time; in UTC, some of them fall on 2026-10-20.

Merged after the 2026-10-19 snapshot and before the 2026-10-25 fixes below (`main` 5d0c8d1):
#264 (plan status), #265 (nested-doc link check), #266 (Jev conformance generator
`--check`/`--out`), #267 (expgate golden-vector generator hash lock), #268
(decision-control canonical decision ids in record schemas 4 and 5), #269
(published 0.1.0 docs; P-016 closed), #270 and #274 (notebook pruning in `src/`),
#271 (model-coverage proposals), #273 (P-036 outreach trigger), #275 (GitHub Pages
site serving schemas at their `$id` paths plus conformance vectors), and
#276–#279 (Dependabot bumps).

Fixes merged 2026-10-25 (`main` 97735ec). Each PR had an independent review with a PASS verdict and green required checks before the owner squash-merged it:

| PR | Change |
| --- | --- |
| #280 | Security pins and floors; 45 open Dependabot alerts to 0 (see [Security](#where-we-start)) |
| #281 | `continual_delivery` counts only today's merges; removes the 1,000-merged-PR lockout |
| #282 | `jev-decision` closes HTTPError responses |
| #283 | `workspace.py` rejects Python keywords as package names |
| #284 | Move uv dev dependencies to a PEP 735 dependency group |
| #285 | Outreach retries unposted announcements and paginates discussions (P-036) |

| Plan ID | Outcome | Evidence |
| --- | --- | --- |
| P-001 | Exact-head reviewed merge gate and recurring controller | #133 |
| P-002 | Repository links and commands repaired after the move to `ai-workflows/` | #172, #207 |
| P-003 | Bounded, CI-checked baseline for the legacy `src/` workbench | #173, #193 |
| P-004 | experiment-gate boundary and malformed-input coverage | #135, #144, #206 |
| P-005 | RELIA ranking path routed through the input guard | #176 |
| P-006 | Personal and infrastructure identifiers and third-party material removed; security, contribution, conduct and citation files added | #224 |
| P-007 | Wheels with console scripts, SPDX license metadata, single-source versions and changelogs; CI builds, `twine check --strict`, installs and smoke-runs each wheel | #224 |
| P-008 | Release-review defects fixed with regression tests (expgate unknown keys and zero-variance guardrails; Jev refusals, unknown probabilities and transport errors; decision-control self-approval, queue corruption and STALE exit codes) | #224 |
| P-009 | Tampering makes `experiment-gate-verify` and `decision-control replay` exit 1. Jev part moved to P-017 | #224 |
| P-010 | Tag-driven release workflow with `scripts/release.py check --tag`; GitHub Releases for all three 0.1.0 tags | #224; tags `*/v0.1.0` |
| P-011 | JSON Schemas (2020-12) shipped as package data and 176 conformance vectors (54 valid, 62 tampered, 60 invalid) for the three packages; expgate decision schema 3, Jev answer record schema 2 and decision-control record schema 4 (5 with P-015) and evaluation schema 2 use RFC 8785; Jev `evaluation.json` and `provenance.json` schema 2 have no canonical form (provenance pins exact file bytes); CI validates produced records against the schemas, and an independent Node/Ajv job (`scripts/conformance`) validates every vector's schema and recomputes every valid vector's digest. The check uses a pinned Ajv 8.20.0 script, not `ajv-cli` | #248 (expgate), #250 (decision-control), #251 and #252 (Jev), #249 (checker) |
| P-012 | Signed records: in-toto Statement v1 in a DSSE envelope, HMAC-SHA256 in-package and Sigstore through external `cosign`; `--require-signature` on `experiment-gate-verify`, `jev-decision-verify` and `decision-control replay` / `replay-evaluation`; CI signs keylessly with the GitHub OIDC identity and verifies with the package. Key handling is documented in `SECURITY.md`. **The owner has not yet approved key handling** (generation, storage, rotation as written there) | #253 (decision-control), #255 (Jev), #256 (expgate), #259 (docs), #262 (malformed signature fields) |
| P-013 | Golden vectors compare every `expgate.stats` estimator with scipy, statsmodels, gbstats and confseq; default tests read committed JSON without those libraries and a CI job regenerates and diffs them; the cross-check led to `exact_tail` options for tail probabilities | #237 |
| P-015 | Action registry (`reassign_ticket`, `set_ticket_priority`), record schema 5, OPA and Cedar adapters with fixtures recorded from OPA 1.21.2 and Cedar CLI 4.14.0; replay re-evaluates when the tool is on `PATH`, otherwise it is digest-only (exit 0 with a notice; `--require-reevaluation` exits 2) | #257 |
| P-016 | **Done 2026-10-19 PDT:** 0.1.0 of all three packages on PyPI, with wheels, sdists and GitHub trusted-publishing attestations | [expgate](https://pypi.org/project/expgate/0.1.0/), [decisioncontrol](https://pypi.org/project/decisioncontrol/0.1.0/), [jevdecision](https://pypi.org/project/jevdecision/0.1.0/); clean Python 3.11 pinned installation and root quickstart passed (details in [phase 0](phase-0-ship-0.1.md#status-2026-10-19)); docs follow-up #238 completed 2026-10-20T05:43Z (#269; confirmed 2026-10-25) [docs follow-up pending] |
| P-017 | `jev-decision-verify` for answer records (schema 2 embeds the questions and the raw response under an RFC 8785 digest) and `--evaluation DIR`; schema 1 answers stay readable and exit 2; completes P-009 | #246, #251, #252; signing #255 |
| P-018 | Stale status claims corrected: RELIA roadmap and changelog, `CITATION.cff` (`version`, `date-released`, `license`), `scripts/README.md` and the CONTRIBUTING link | #234 |
| P-019 | 2026-10-25: 0 open Dependabot alerts after #280 fixed the 45 created 2026-10-23/24 [0 open on 2026-10-19, every alert `fixed`, none dismissed; 100 open on 2026-10-18]; `src/` stays in the repository. On 2026-10-19, the bounded `src baseline` check was green and `make workspace-check` passed (7 components; the P-019 acceptance said 6, before #249 added the `conformance` component) | #236, #244, #280. Reopened 2026-12-13 and fixed 2026-12-17 (#351); see [Open items](#open-items) |
| P-025 | `experiment-gate --from growthbook results.json --mapping mapping.json` converts a GrowthBook results export into a schema-3 record that keeps the export's digest; fixtures were captured from a throwaway self-hosted GrowthBook 5.1.0 with synthetic data, so this is software-behavior evidence and no real GrowthBook user has run it | #254 |
| P-026 | LangGraph example mapping `interrupt()` and `Command(resume=…)` onto decision-control submit and approve/reject and an exported record that replays; the proposer's own approval is refused, and a forged record naming the proposer as reviewer fails replay with exit 1; LangGraph is a dev-only dependency tested in CI | #260 |
