# Workshop paper draft

**Is the Record Evidence? What Replay Adds to Hash and Schema Checks on Records of AI-Assisted Go/No-Go Decisions**

Draft of 2026-11-21 for plan item P-037, revised on 2026-11-22, and on 2026-11-29 for the [Bench2Evidence](https://bench-to-evidence.github.io/) bridge at AAAI-27 ([decisions](../../.plan/decisions.md), adopted 2026-11-29). It has not been peer reviewed. The owner submits it; until this page records a submission, it has not been submitted anywhere.

**Before a named submission, complete the author block.** The named build lists both authors. Add each author's affiliation and contact details in `\paperaffiliation` near the top of `paper.tex` to meet the AAAI kit's address and email requirements. The anonymous build suppresses the block.

The paper is four pages plus references and an appendix. It does not present the record format as new: signed, offline-verifiable receipts for agent decisions already exist, and some of their verifiers re-apply rules. It measures what recomputing the verdict from inputs kept in the record adds over a hash + JSON Schema check: on the conformance vectors, and on every single-leaf edit of the valid vectors, with digests left stale and with digests recomputed. It states that replay is a consistency check that makes a record checkable, not independent, what the records do not bind for an LLM agent, and where other work is ahead.

## Files

| File | Purpose |
| --- | --- |
| `paper.tex` | Source. Uses the AAAI-27 Author Kit when its two files are present, otherwise a plain two-column article with the same page geometry. |
| `paper-anonymous.tex` | Wrapper that builds the anonymized version from `paper.tex`. |
| `references.bib` | The cited entries only. Each was checked against its source page on 2026-11-21; the entries changed in the revision (revision 04 of the Farley draft, the MCP Tools page, the published versions of Tan et al. and South et al., the dates of the JSON Schema draft, the in-toto Statement specification) were checked on 2026-11-22, and the eight entries added on 2026-11-29 (Janus, Tracekit, Hearsay, Auditable Claims, Actions with Receipts, Luo et al., Santos-Grueiro, the Gruszka draft at revision -12) on that day, as was revision -01 of the Sahu draft. |
| `paper.pdf` | Named build made with the kit and tectonic 0.17.0. Rebuild it after any change to the source. |

## Build

The kit files are not redistributed here. Download the AAAI-27 Author Kit from <https://aaai.org/authorkit27/> and put `aaai2027.sty` and `aaai2027.bst` next to `paper.tex`; git ignores them.

```sh
cd docs/paper
mkdir -p build
tectonic --outdir build paper.tex              # build/paper.pdf
tectonic --outdir build paper-anonymous.tex    # build/paper-anonymous.pdf
cp build/paper.pdf paper.pdf
```

With pdfLaTeX, for example on Overleaf, upload the three source files and the two kit files, then:

```sh
pdflatex paper && bibtex paper && pdflatex paper && pdflatex paper
```

For the anonymous PDF run the same four commands on `paper-anonymous`; on Overleaf, choose `paper-anonymous.tex` as the main document.

- Only tectonic builds were made. No pdfLaTeX build has been checked, and package versions differ, so re-check the page count on the PDF you submit.
- The tracked PDF has four main-text pages plus references and an appendix. The Bench2Evidence call does not say those extra pages are exempt; use a self-contained PDF within the selected track’s total page range unless the organizers confirm otherwise.
- The fallback layout without the kit files is only an approximation: it runs about 11 lines onto page 5 (and 13 pages in all, against 12 with the kit). Check the page limit on a build with the kit.
- Keep the sources ASCII. With the kit's Type 1 fonts under tectonic, a typed dash or curly quote is dropped without an error.
- `paper.tex` contains three guarded shims for tectonic and a fallback preamble. pdfLaTeX skips the shims. Remove both blocks if a venue wants the kit preamble untouched.
- `\nocopyright` removes the AAAI copyright line in the named build, as AAAI asks for workshop papers. Delete that line for an AAAI Press publication.

## Bench2Evidence submission requirements

Use the organizer’s call and the [OpenReview submission form](https://openreview.net/group?id=AAAI.org/2027/Bridge/Bench2Evidence), not the general AAAI bridge dates.

| Call | Due | Length | Review | Proceedings |
| --- | --- | --- | --- | --- |
| [Bench2Evidence bridge](https://bench-to-evidence.github.io/), AAAI-27 B2 | 2026-12-07 23:59 AoE; 2026-12-08 11:59 UTC / 19:59 Taipei in OpenReview | short 2–4 pages; full 6–8 pages; AAAI-27 format | review anonymity not stated; authors are visible to the venue on OpenReview | non-archival; the form fixes the license at CC BY 4.0 and asks for two consents |

The bridge meets in Montréal on February 16–17, 2027. An author or colleague may present but must be there in person and registered with AAAI-27. If nobody can attend, the remote statement of interest is a different track, not a remote presentation option. The longer P-038 study has its own [plan and venue targets](../../.plan/decisions.md).

## Before submitting

- **Author block.** See the owner action at the top of this page.
- **Results commit.** The paper uses the [published offline evaluation](../../scripts/conformance/results/RESULTS.md), regenerated at `56cdcd0` in [#324](https://github.com/BichengWang/ai-decision-system/pull/324). The [later rewrite study](../../scripts/conformance/rewrite-study/PROTOCOL.md) is separate; do not combine its denominators or claim its results in P-037.
- **OpenReview.** Every author needs an active profile. Confirm approval to share author emails with the program chairs and to release the PDF and author names publicly if accepted. A non-archival submission is not a private submission.
- **Use of AI tools.** Follow the venue's rule and add the statement it asks for. AAAI's publications policy says the use of an AI system in developing a publication "is only allowed if its role is properly documented in the manuscript"; the AAAI-27 call says authors "remain fully responsible for all submitted material".
- **Double-blind venues.** The anonymous build hides the authors, the two URLs and the commit ids. The package names, command names, file paths and quoted program output (for example the message the chained example prints) still identify the repository.
- **Cited drafts.** The Internet-Drafts are works in progress and are revised often; the Farley draft moved to revision 04 on 2026-11-22 and is cited at 04. Re-check each draft's latest revision, and whether the arXiv preprints have since been published.
- **Appendix.** The main text points into the appendix eight times: Section 1 (Appendices C and F), Section 3 (Appendix D), Section 4 (Appendices A and B, Table 6), Section 5 (Appendix B) and the caption of Table 2 (Table 4). For a venue that allows no appendix, first reword or remove those eight references, then delete from the `\clearpage` after `\bibliography{references}` up to, not including, `\end{document}`. Deleting the appendix alone prints "??" in their place, and the build still succeeds.
- **Numbers.** If anything under `scripts/conformance/results/` changes, update the paper.

## Where the numbers come from

Appendix F of the paper names the file behind each statement. The results in `scripts/conformance/results/` name the commit they were generated from, `56cdcd0` on main (#324), and record the git tree ids of the three packages and the evaluator. In short:

| Numbers | Source |
| --- | --- |
| 185 vectors (56 valid, 64 tampered, 65 invalid); 36 of 64 tampered and 6 or 12 of 65 invalid vectors accepted by the baseline; 4,214 edits, 4,184 rejected stale, 3,466 resealed, 3,474 with OPA; exit codes; record sizes | [`scripts/conformance/results/RESULTS.md`](../../scripts/conformance/results/RESULTS.md) and `results.json` next to it |
| The baseline on the edited records: resealed, 1,104 rejected by the baseline, 2,375 (56.4%) only by the verifiers, 735 by neither, 13 only by the baseline; stale, 3,619 and 565; the split by exit code (2,263 mismatches and 112 input rejections that the baseline accepts) | `RESULTS.md`, section (c), "Hash + JSON Schema baseline on the edited records"; `results.json` at `/mutations/total/<mode>/baseline_strict` and `/mutations/by_type/<i>/<mode>/baseline_strict` |
| Per-package rows of the sweep table | Sums of the per-record-type rows of that file |
| The 748 passing edits by kind (333 inputs, 295 labels, 61 external-policy edits, 46 free text, 13 schema versions) | Our grouping of the per-field counts at `/mutations/by_type/<i>/resealed/undetected_field_counts`; Appendix B lists the grouping |
| What each tampered vector is | The `note` of the vector in `ai-workflows/*/conformance/manifest.json` |
| Canonical-form digests, replay tolerance, signing, exit codes | [`docs/DECISION_RECORDS.md`](../DECISION_RECORDS.md), [`SECURITY.md`](../../SECURITY.md) and [`.plan/decisions.md`](../../.plan/decisions.md) |
| Policy order, reviewer rules, external policy binding | `ai-workflows/decision-control/decisioncontrol/` (`policy.py`, `store.py`, `evidence.py`, `adapters/`) |

Nine statements rest on the code and a scratch run instead of a committed result, each about an edit the sweep does not make: an approval by a listed reviewer written into a pending record and re-hashed; a self-approval that also renames the proposer, re-hashed; an approval by an unlisted reviewer whose name is added to the frozen list, with both digests recomputed; a self-approval rewritten as schema 2; a frozen OPA `DENY` deleted and re-hashed; a schema 2 `HOLD` record with an extra first `"decision": "SHIP"`; a model name changed in both places of an answer record and re-hashed; a record v5 whose approval is dated before its submission, or whose execution is dated before its approval, re-hashed (replay does not check that event times are in order); and one `if`/`then` schema rule that rejects the lead example. Appendix B says so.

## What the paper does not claim

- The evaluated snapshot had no outside users, pilot, outside reproduction or outside contribution. The Node checker is a separate implementation from the same project.
- No model or agent was run. Every answer, probability and proposal is a hand-written or synthetic fixture.
- The rates describe this corpus and single-leaf edits. They are not detection rates for records in general or against an adversary.
- No claim that a record that verifies was a right or an authorized decision. Replay is a consistency check: inputs and identities are what the producer supplied, whoever rewrites a record consistently passes, and an HMAC signature names no one.
- No compliance claim, and nothing beyond version 0.1.0 of the packages is released.
