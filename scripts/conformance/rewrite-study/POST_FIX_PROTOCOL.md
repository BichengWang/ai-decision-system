# P-038 matched schema 6 follow-up

Question: On the frozen synthetic Decision Control rewrites, which earlier misses does schema 6 turn into replay mismatches, and does the newer verifier still replay the unchanged archive as before?

## Design

- Archive: all 44 generated `control` cases from `baseline.json`. Compare the committed pre-fix exit and candidate SHA-256 to the exit on the same bytes at `0b7c825a316435f2d7933558c6489b089960e8e7` (#336). Do not alter the baseline protocol, cases, or outputs.
- Matched schema comparison: for each of the four fixed indices, use the original, equivalent re-export, backward approval timestamp, approval transfer, omitted execution and changed review note from the frozen cases (24 pairs). For the schema 6 side, preserve each scenario and carry the review binding from its valid original. Use the published schema 6 envelope and recompute the outer digest. An equivalent re-export changes bytes, not parsed content. No additional edits or selection after measuring.
- Check the schema 6 candidates with strict hash + JSON Schema on the same files replay reads. This separates shape and digest failures from additional replay mismatches. Check whether the paired control cases remain valid. Record both arms' candidate hashes, exits, and detection counts by case class; execution errors are not detections.
- Report archived downgrade cases separately. No production version-floor behavior is assumed or measured. No external policy engine, provider, live model, or real approval is involved.

## Expected interpretation

Backward approval times and transferred reviews with an intact binding should become mismatches. Omissions and changed free-text notes are deliberately retained as negative controls: local replay is not a witness and does not authenticate a reviewer. If any archived exit changes, any valid control fails, or any verifier fails to execute, retain and flag the run rather than adjusting the cohort. These cases were known before schema 6 was designed, so this is a targeted paired regression study, not a held-out estimate or deployment-risk measurement.
