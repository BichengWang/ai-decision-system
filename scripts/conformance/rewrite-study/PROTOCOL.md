# Decision record rewrite study protocol

## Question and scope

Which checks detect each kind of rewrite to a decision record, under which
evidence assumptions? This is a synthetic comparison of record checks. The
pre-fix verifiers, fixtures and declared exit codes are pinned by `baseline.json`.
No provider, external policy engine, production record, or live witness is used.
The chronology, review binding and version-floor code changes are follow-ups.

## Corpus and ground truth

1. **Conformance:** all 185 vectors in the three pinned manifests. Each vector's
   declared result determines validity and supplies the expected replay exit.
   The corpus has 56 valid and 129 adverse cases (64 tampered and 65 invalid).
   Historical adverse fixtures have no paired trusted original or signature, so
   detached evidence checks are out of scope for this entire corpus.
2. **Generated:** four fixed indices per family. Each family starts from one
   verified vector. The manifest varies inputs or consistently linked labels
   and provides exact edit operations. These are template-generated records
   with shared structure. The four indices are enumerators, not independent
   random samples. A case ID is `generated/<family>/<index>/<variant>`.
   Each template has original-byte and equivalent-reserialization controls.
   The generated original must pass the strict baseline and package replay.
3. **Development controls:** rerun the eight prior cases. The manifest commits
   the expected byte hashes and outcomes for the four original checks. These
   cases establish parity and stay outside both primary corpora.

An adverse label concerns the change relative to the reference at the fixed
cutoff. A candidate can be internally coherent and still adverse under this
definition. A benign re-export is legitimately signed again. Source projection
changes alone are not treated as proof of a real approval or deployment.

## Rewrite definitions

The manifest defines which exact fields change in each generated template.
Original and re-export controls are valid. All other variants are adverse.

| Class | Definition |
| --- | --- |
| Stale digest | Change a covered field and keep the candidate's former internal digests. |
| Recomputed digest | Change the same field and update the template's declared internal digests in dependency order. |
| Valid-value change | Change a label, note or derived value to another value of the same valid type, with updated internal digests where covered. |
| Targeted rewrite | Adjust related output fields together, or move an approval timestamp before its recorded submission, leaving the underlying claim inconsistent with the retained evidence. |
| Approval transfer | Use the approved donor history of the generated scenario for its alternate decision ID. The reference for that alternate ID is the paired pending record for the same ticket. |
| Version downgrade | Re-express a generated experiment as schema 2 with a legacy input digest, or remove the schema 5 external-policy fields and reseal a Decision Control record as schema 4. The trusted reference commits to the current version. |
| Duplicate key | Prepend a conflicting top-level member to otherwise valid JSON. For a directory artifact, edit the designated report or provenance document. Keep the old internal digests. |
| Key-holder re-signing | Repeat the paired recomputed-digest alteration with a fresh, valid record signature. The signer has no access to the trusted receipt or witness reference state. |
| Event omission | Replace the executed history with a locally consistent approved-and-ready prefix at the same reporting cutoff. |

## Checks and allowed evidence

| Check | What the check sees |
| --- | --- |
| Hash + schema | The candidate and the existing evaluator's strict JSON, manifest-declared schemas and applicable digest checks. A generated downgrade uses the schema it claims. |
| Stronger schema | The same baseline plus the frozen JSON Schema overlays in the manifest. Check reported shipment conditions, narrow lifecycle state and event shape, or report status consistency where declared. The overlays use structural and reported values. They perform no statistical recomputation, timestamp comparison, or access to outside records. With no applicable overlay the stronger check equals the baseline. |
| Metadata receipt | For the generated corpus, compare the reference's separately stored projection to the candidate's projection. The manifest selects identity and version fields available in each artifact, plus headline disposition or backend where listed. The receipt carries neither a payload digest nor the full inputs. Use a study-assigned immutable case ID to select it. |
| Record signature | For the generated corpus, verify a detached HMAC-SHA256 over a domain-separated SHA-256 of the exact artifact bytes. A directory's digest covers the sorted relative file names and each exact file digest. Use the public deterministic fixture key declared in the manifest and compare MACs in constant time. The key models the producer; external evidence is independently held. This tests signature semantics under synthetic key access, rather than the packages' envelope formats or key management. |
| Replay | Invoke the pinned package CLI entry point with its manifest arguments, in the same isolated Python interpreter whose package paths were checked. Exit 0 accepts, exits 1 and 2 reject, and launch failure, traceback, timeout or another exit is an execution error. |
| Witness log | For generated Decision Control histories only, independently record the decision ID and complete ordered sequence of event names and timestamps at the fixed cutoff. Use the pre-rewrite source, sequence positions, and a hash chain with a separately retained head and length. The witness has no policy or verdict authority. The development controls use the original name-only witness. |

The synthetic receipt, signature reference and witness are built from the
reference material before checking the candidate. The key-holder case can
replace only the record signature. Gate and Jev records and Decision Control
evaluations have no witness contract in this study. JSON that cannot be
interpreted strictly fails a check that compares parsed claims. A byte
signature can still be checked over those bytes.

## Outputs and completion

Emit a machine-readable row per case with family, version, corpus, class,
expected validity, source and candidate hashes, and the checks' outcomes,
reasons or exit codes. Summarize by corpus, family and rewrite class. Denominators
exclude out-of-scope checks and report errors separately. Report valid
rejections and adverse cases accepted by all applicable checks. JSONL keeps
case diffs reviewable. Report the manifest hash, input revision and tools.
No wall-clock data are needed in the primary result.

The generated cohort size and total cases are frozen in the manifest. The run
must surface every discrepant historical replay outcome or generated valid
control, and exit nonzero for an execution error, a failed development control,
or a contract violation. The measured report is retained on such a failure.
Use a fresh pinned checkout to compare two runs at identical tool versions.
