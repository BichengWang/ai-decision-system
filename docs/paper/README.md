# Workshop paper draft

**Is the Record Evidence? What Replay Adds to Go/No-Go Record Checks**

A four-page short paper, references included, for the [Bench2Evidence](https://bench-to-evidence.github.io/) bridge at AAAI-27. Drafted on 2026-11-21 for plan item P-037 and revised on 2026-11-22, 2026-11-29 and 2026-12-07 ([decisions](../../.plan/decisions.md)). It was submitted on 2026-12-08 and not accepted; see [Outcome](#outcome).

## Outcome

Bench2Evidence did not accept the paper (decision 2026-12-14). The reviews found it relevant and raised four gaps, paraphrased here:

- Every case is synthetic and written by this project.
- The stronger schema may be too weak a comparator, so replay's gain may come from its extra checks rather than from recomputation.
- The schema 6 cases are the ones that motivated schema 6.
- The work compares known mechanisms rather than adding a technique.

The four-page paper stays here as the record of what was submitted, and the submission sections below describe that submission. The [plan](../../.plan/README.md#next-steps-2026-12-16) says how the proposed next paper handles each gap.

## What the paper covers

The paper does not present the record format as new: signed, offline-verifiable receipts for agent decisions already exist, and some of their verifiers re-apply rules. It asks what replay checks beyond hash and schema checks, which rewrites need evidence held outside the record, and which gaps one schema change closes. Each question has its own synthetic cohort, and the cohorts are not pooled:

| | Cohort | From |
| --- | --- | --- |
| E1 | 4,214 single-field edits of the 56 valid conformance vectors, with digests stale and recomputed | P-037 offline evaluation ([#324](https://github.com/BichengWang/ai-decision-system/pull/324)) |
| E2 | 128 adverse and 40 valid generated rewrites, checked by a stronger schema, replay, a metadata receipt, a detached HMAC and a witness log | P-038 baseline ([#334](https://github.com/BichengWang/ai-decision-system/pull/334)) |
| E3 | 24 matched schema 5 and schema 6 Decision Control cases, and the 44 archived ones | P-038 comparison after schema 6 ([#336](https://github.com/BichengWang/ai-decision-system/pull/336), [#341](https://github.com/BichengWang/ai-decision-system/pull/341)) |

A seven-case release-review example ([#339](https://github.com/BichengWang/ai-decision-system/pull/339)) opens the paper: every report replays, yet five lack the evidence a release decision needs. The Method section defines the checks, a threat model graded by what a rewriter can recompute, and the measures; the evidence-audit section turns the results into an evidence-audit table of which go/no-go claim each check supports and the gap that remains.

## Submission checklist for Bench2Evidence (owner)

- **Author block or anonymous build.** The named build lists both authors and no affiliation. Add each author's affiliation, address and email in `\paperaffiliation` near the top of `paper.tex`, or upload the anonymous build, which withholds the names, the repository URL and the commit ids. Package names and file paths still identify the repository.
- **Venue statements.** AAAI's publications policy says the use of an AI system in developing a publication "is only allowed if its role is properly documented in the manuscript". `paper.tex` ends with an "AI use" paragraph; check that it still describes how AI was used. For any other statement, build the PDF you upload from an untracked wrapper that defines `\paperstatements` (paragraphs printed before the references) and then reads `paper.tex`, as `paper-anonymous.tex` does with `\paperanonymous`, and check that PDF's page count.
- **OpenReview.** Every author needs an active profile. Both authors must agree to share their emails with the program chairs and to the public release of the PDF and author names if the paper is accepted; the form fixes the license at CC BY 4.0. A non-archival submission is not a private submission.
- **Presenter.** An author or a colleague must present in person in Montréal and be registered for AAAI-27. Papers cannot be presented remotely.
- **Numbers.** `python3 scripts/paper_numbers.py`, run from the repository root, must pass after any change to the paper or to the files listed under [Where the numbers come from](#where-the-numbers-come-from).
- **Cited drafts.** Internet-Drafts and arXiv preprints are revised often. Re-check the cited revisions before a final version.

### Submission fields

| Field | Text |
| --- | --- |
| Title | Is the Record Evidence? What Replay Adds to Go/No-Go Record Checks |
| Keywords | decision records, deterministic replay, AI evaluation, evidence provenance, deployment audits |
| TL;DR | On fixed synthetic go/no-go records, replay detects inconsistencies that hash and schema checks miss, but it does not establish that the recorded inputs or approvals are genuine. |
| Abstract | The `abstract` environment of `paper.tex`, which contains no TeX macros |

## Files

| File | Purpose |
| --- | --- |
| `paper.tex` | Source. Uses the AAAI-27 Author Kit when its two files are present, otherwise a plain two-column article with the same page geometry. |
| `paper-anonymous.tex` | Wrapper that builds the anonymized version from `paper.tex`. |
| `references.bib` | Entries checked against their source pages on 2026-11-21, 2026-11-22 and 2026-11-29 for this draft and its earlier revisions. The four-page draft cites five of them. |
| `figures/evidence-model.tex` | Source of Figure 1, a TikZ drawing built on its own, because the AAAI kit wants figures included as graphics files. |
| `figures/evidence-model.pdf` | Figure 1 as `paper.tex` includes it, unscaled. Rebuild it after any change to its source. |
| `paper.pdf` | Named build made with the kit and tectonic 0.15.0. Rebuild it after any change to the source. |

## Build

The kit files are not redistributed here. Download the AAAI-27 Author Kit from <https://aaai.org/authorkit27/> and put `aaai2027.sty` and `aaai2027.bst` next to `paper.tex`; git ignores them.

```sh
cd docs/paper
mkdir -p build
tectonic --outdir build figures/evidence-model.tex   # only after editing Figure 1
cp build/evidence-model.pdf figures/
tectonic --outdir build paper.tex              # build/paper.pdf
tectonic --outdir build paper-anonymous.tex    # build/paper-anonymous.pdf
cp build/paper.pdf paper.pdf
```

With pdfLaTeX, for example on Overleaf, upload the three source files, `figures/evidence-model.pdf` and the two kit files, then:

```sh
pdflatex paper && bibtex paper && pdflatex paper && pdflatex paper
```

For the anonymous PDF run the same four commands on `paper-anonymous`; on Overleaf, choose `paper-anonymous.tex` as the main document.

- Only tectonic builds were made. No pdfLaTeX build has been checked, and package versions differ, so re-check the page count on the PDF you submit.
- With the kit, the named and the anonymous builds are each four US Letter pages, references included, with no appendix.
- The fallback layout without the kit files is only an approximation; check the page limit on a build with the kit.
- Figure 1 is grayscale and drawn at its printed size, 6.9 by 1.9 inches, with 7 and 8 point text. Edit it at that size; do not scale it in `paper.tex`.
- Keep the sources ASCII. With the kit's Type 1 fonts under tectonic, a typed dash or curly quote is dropped without an error.
- `paper.tex` contains three guarded shims for tectonic and a fallback preamble. pdfLaTeX skips the shims. Remove both blocks if a venue wants the kit preamble untouched.
- `\nocopyright` removes the AAAI copyright line in the named build, as AAAI asks for workshop papers. Delete that line for an AAAI Press publication.

## Bench2Evidence submission requirements

Use the organizer’s call and the [OpenReview submission form](https://openreview.net/group?id=AAAI.org/2027/Bridge/Bench2Evidence), not the general AAAI bridge dates.

| Call | Due | Length | Review | Proceedings |
| --- | --- | --- | --- | --- |
| [Bench2Evidence bridge](https://bench-to-evidence.github.io/), AAAI-27 B2 | 2026-12-07 23:59 AoE; 2026-12-08 11:59 UTC / 19:59 Taipei in OpenReview | short 2–4 pages; full 6–8 pages; AAAI-27 format | review anonymity not stated; authors are visible to the venue on OpenReview | non-archival; the form fixes the license at CC BY 4.0 and asks for two consents |

The bridge meets in Montréal on February 16–17, 2027. An author or colleague may present but must be there in person and registered with AAAI-27. If nobody can attend, the remote statement of interest is a different track, not a remote presentation option. P-038's own manuscript keeps its [plan and venue targets](../../.plan/decisions.md).

## Where the numbers come from

[`scripts/paper_numbers.py`](../../scripts/paper_numbers.py) checks every cell of Tables 1 and 2, and the counts the text quotes, against these files, and runs the release-review example itself. Figure 1 and Table 3, the evidence audit, contain no counts; the Method section defines the measures (Eqs. 1 to 3) that the text and table captions use.

| Paper | Numbers | Source |
| --- | --- | --- |
| E1 and Table 1 | Stale and resealed edits; the 2,375 verifier-only rejections split into 2,263 mismatches and 112 input rejections; by record type, 464 of 1,212 resealed edits to action records and 1,911 of 3,002 to the others; 3,474 with OPA available | [`scripts/conformance/results/results.json`](../../scripts/conformance/results/results.json): `.mutations.total.<mode>.baseline_strict`, `.mutations.by_type` and `.caller_path.total`; also [RESULTS.md](../../scripts/conformance/results/RESULTS.md) |
| E2 and Table 2 | Rejections per check and rewrite class, with each check's applicable denominator; replay's gain of 40 over the stronger schema (converse 0) and the 8 cases that pass every check; by family, replay rejects 8 of 36 action histories, the same cases as the strict hash/schema check, and 76 of 92 in the other families | Rows whose `corpus` is `generated` in [`cases.jsonl`](../../scripts/conformance/rewrite-study/results/cases.jsonl), with `family` `control` for action histories; definitions in the [protocol](../../scripts/conformance/rewrite-study/PROTOCOL.md) |
| E3 | Matched schema 5 and schema 6 outcomes per scenario, the gains of schema 6 replay over schema 5 replay (8) and over the strict schema 6 check (4, converse 0), and the 44 archived exits | `pairs` and `archive` in [`schema6-results.json`](../../scripts/conformance/rewrite-study/schema6-results.json); definitions in the [follow-up protocol](../../scripts/conformance/rewrite-study/POST_FIX_PROTOCOL.md) |
| Release example | The seven release-review cases | [`benchmark.py`](../../ai-workflows/experiment-gate/benchmarks/release-review/benchmark.py), unchanged since `329a5d2` |

All three measurements were rerun on 2026-12-07 from clean checkouts of their pinned commits. The E1 evaluator at `56cdcd0`, with Node v26.10.0, Python 3.13.16 and opa 1.21.2 on the caller's PATH, reproduced `results.json` and `RESULTS.md` byte for byte, including the `caller_path` section, the separate run with OPA available. The E2 runner at `c3d25d7`, against verifiers at `2a59c6d`, reproduced all three files in `rewrite-study/results/` byte for byte with the pinned Node v25.6.1 and Python 3.13.9; with Node v26.10.0 and Python 3.13.16, all 361 rows of `cases.jsonl` matched and the summaries differed only in the recorded versions. E3 reproduced `schema6-results.json` byte for byte with Node v26.10.0 and Python 3.13.16. The conformance README gives the commands and versions for [E1](../../scripts/conformance/README.md#offline-evaluation), [E2](../../scripts/conformance/README.md#decision-record-rewrite-study) and [E3](../../scripts/conformance/README.md#matched-schema-6-follow-up).

## What the paper does not claim

- The evaluated snapshot had no outside users, pilot, outside reproduction or outside contribution. The Node checker is a separate implementation from the same project.
- No model or agent was run. Every answer, probability and proposal is a hand-written or synthetic fixture.
- The counts describe these cohorts and edit operators. They are not detection rates for records in general, frequencies of real incidents, or rates against an adversary.
- E3's cases are the ones that motivated schema 6, so it is a regression check, not a holdout. It tests neither a writer who also recomputes the review binding nor a minimum schema version.
- No claim that a record that verifies was a right or an authorized decision. Replay is a consistency check: inputs and identities are what the producer supplied, whoever rewrites a record consistently passes, and an HMAC signature names no one.
- No compliance claim, and nothing beyond version 0.1.0 of the packages is released.
