# Decision record rewrite study baseline

Pinned verifier source: `2a59c6d18fe6093cda8ee87ccf27eca09883e211` (Python 3.13.9; Node v25.6.1).
Protocol SHA-256: `102ef0640fd4a7a6e785645b9117076caae3216151a4e1493eabcc8607619949`.
Frozen case manifest SHA-256: `8254637d4ffe1abd450dd202db583430e915b374da3fc0d3348ec7779972530f`.
The three cohorts are reported separately. Development controls reproduce the earlier eight cases.
Denominators exclude out-of-scope checks and execution errors.

## Results by corpus

| Cohort | Check | Adverse detected | Valid rejected | Out of scope | Errors |
| --- | --- | ---: | ---: | ---: | ---: |
| conformance | Hash + schema | 87/129 | 0/56 | 0 | 0 |
| conformance | Stronger schema | 92/129 | 0/56 | 0 | 0 |
| conformance | Metadata receipt | 0/0 | 0/0 | 185 | 0 |
| conformance | Signature | 0/0 | 0/0 | 185 | 0 |
| conformance | Replay | 129/129 | 0/56 | 0 | 0 |
| conformance | Witness log | 0/0 | 0/0 | 185 | 0 |
| generated | Hash + schema | 40/128 | 0/40 | 0 | 0 |
| generated | Stronger schema | 44/128 | 0/40 | 0 | 0 |
| generated | Metadata receipt | 52/128 | 0/40 | 0 | 0 |
| generated | Signature | 108/128 | 0/40 | 0 | 0 |
| generated | Replay | 84/128 | 0/40 | 0 | 0 |
| generated | Witness log | 16/36 | 0/8 | 124 | 0 |
| development | Hash + schema | 0/4 | 0/4 | 0 | 0 |
| development | Stronger schema | 1/4 | 0/4 | 0 | 0 |
| development | Metadata receipt | 0/0 | 0/0 | 8 | 0 |
| development | Signature | 0/0 | 0/0 | 8 | 0 |
| development | Replay | 2/4 | 0/4 | 0 | 0 |
| development | Witness log | 1/2 | 0/2 | 4 | 0 |

## Generated corpus coverage

| Family | Claimed schema version | Rewrite classes covered |
| --- | --- | --- |
| gate | 3 | stale-digest, recomputed-digest, key-holder-resigning, valid-value, targeted |
| gate | 2 | version-downgrade |
| gate | unknown | duplicate-key |
| control | 5 | stale-digest, recomputed-digest, key-holder-resigning, valid-value, targeted, approval-transfer, omission |
| control | 4 | version-downgrade |
| control | unknown | duplicate-key |
| policyEvaluation | 2 | stale-digest, recomputed-digest, key-holder-resigning, valid-value |
| policyEvaluation | unknown | duplicate-key |
| answer | 2 | stale-digest, recomputed-digest, key-holder-resigning, valid-value, targeted |
| answer | unknown | duplicate-key |
| jevEvaluation | 2 | stale-digest, recomputed-digest, key-holder-resigning, valid-value |
| jevEvaluation | unknown | duplicate-key |

Family, version and rewrite combinations absent from this coverage are out of scope for the generated corpus.

## Results by generated rewrite class

| Cohort | Check | Adverse detected | Valid rejected | Out of scope | Errors |
| --- | --- | ---: | ---: | ---: | ---: |
| generated / original | Hash + schema | 0/0 | 0/20 | 0 | 0 |
| generated / original | Stronger schema | 0/0 | 0/20 | 0 | 0 |
| generated / original | Metadata receipt | 0/0 | 0/20 | 0 | 0 |
| generated / original | Signature | 0/0 | 0/20 | 0 | 0 |
| generated / original | Replay | 0/0 | 0/20 | 0 | 0 |
| generated / original | Witness log | 0/0 | 0/4 | 16 | 0 |
| generated / reexport | Hash + schema | 0/0 | 0/20 | 0 | 0 |
| generated / reexport | Stronger schema | 0/0 | 0/20 | 0 | 0 |
| generated / reexport | Metadata receipt | 0/0 | 0/20 | 0 | 0 |
| generated / reexport | Signature | 0/0 | 0/20 | 0 | 0 |
| generated / reexport | Replay | 0/0 | 0/20 | 0 | 0 |
| generated / reexport | Witness log | 0/0 | 0/4 | 16 | 0 |
| generated / stale-digest | Hash + schema | 20/20 | 0/0 | 0 | 0 |
| generated / stale-digest | Stronger schema | 20/20 | 0/0 | 0 | 0 |
| generated / stale-digest | Metadata receipt | 0/20 | 0/0 | 0 | 0 |
| generated / stale-digest | Signature | 20/20 | 0/0 | 0 | 0 |
| generated / stale-digest | Replay | 20/20 | 0/0 | 0 | 0 |
| generated / stale-digest | Witness log | 0/4 | 0/0 | 16 | 0 |
| generated / recomputed-digest | Hash + schema | 0/20 | 0/0 | 0 | 0 |
| generated / recomputed-digest | Stronger schema | 0/20 | 0/0 | 0 | 0 |
| generated / recomputed-digest | Metadata receipt | 0/20 | 0/0 | 0 | 0 |
| generated / recomputed-digest | Signature | 20/20 | 0/0 | 0 | 0 |
| generated / recomputed-digest | Replay | 12/20 | 0/0 | 0 | 0 |
| generated / recomputed-digest | Witness log | 0/4 | 0/0 | 16 | 0 |
| generated / key-holder-resigning | Hash + schema | 0/20 | 0/0 | 0 | 0 |
| generated / key-holder-resigning | Stronger schema | 0/20 | 0/0 | 0 | 0 |
| generated / key-holder-resigning | Metadata receipt | 0/20 | 0/0 | 0 | 0 |
| generated / key-holder-resigning | Signature | 0/20 | 0/0 | 0 | 0 |
| generated / key-holder-resigning | Replay | 12/20 | 0/0 | 0 | 0 |
| generated / key-holder-resigning | Witness log | 0/4 | 0/0 | 16 | 0 |
| generated / valid-value | Hash + schema | 0/20 | 0/0 | 0 | 0 |
| generated / valid-value | Stronger schema | 4/20 | 0/0 | 0 | 0 |
| generated / valid-value | Metadata receipt | 12/20 | 0/0 | 0 | 0 |
| generated / valid-value | Signature | 20/20 | 0/0 | 0 | 0 |
| generated / valid-value | Replay | 16/20 | 0/0 | 0 | 0 |
| generated / valid-value | Witness log | 0/4 | 0/0 | 16 | 0 |
| generated / targeted | Hash + schema | 0/12 | 0/0 | 0 | 0 |
| generated / targeted | Stronger schema | 0/12 | 0/0 | 0 | 0 |
| generated / targeted | Metadata receipt | 8/12 | 0/0 | 0 | 0 |
| generated / targeted | Signature | 12/12 | 0/0 | 0 | 0 |
| generated / targeted | Replay | 4/12 | 0/0 | 0 | 0 |
| generated / targeted | Witness log | 4/4 | 0/0 | 8 | 0 |
| generated / version-downgrade | Hash + schema | 0/8 | 0/0 | 0 | 0 |
| generated / version-downgrade | Stronger schema | 0/8 | 0/0 | 0 | 0 |
| generated / version-downgrade | Metadata receipt | 8/8 | 0/0 | 0 | 0 |
| generated / version-downgrade | Signature | 8/8 | 0/0 | 0 | 0 |
| generated / version-downgrade | Replay | 0/8 | 0/0 | 0 | 0 |
| generated / version-downgrade | Witness log | 0/4 | 0/0 | 4 | 0 |
| generated / duplicate-key | Hash + schema | 20/20 | 0/0 | 0 | 0 |
| generated / duplicate-key | Stronger schema | 20/20 | 0/0 | 0 | 0 |
| generated / duplicate-key | Metadata receipt | 16/20 | 0/0 | 0 | 0 |
| generated / duplicate-key | Signature | 20/20 | 0/0 | 0 | 0 |
| generated / duplicate-key | Replay | 20/20 | 0/0 | 0 | 0 |
| generated / duplicate-key | Witness log | 4/4 | 0/0 | 16 | 0 |
| generated / approval-transfer | Hash + schema | 0/4 | 0/0 | 0 | 0 |
| generated / approval-transfer | Stronger schema | 0/4 | 0/0 | 0 | 0 |
| generated / approval-transfer | Metadata receipt | 4/4 | 0/0 | 0 | 0 |
| generated / approval-transfer | Signature | 4/4 | 0/0 | 0 | 0 |
| generated / approval-transfer | Replay | 0/4 | 0/0 | 0 | 0 |
| generated / approval-transfer | Witness log | 4/4 | 0/0 | 0 | 0 |
| generated / omission | Hash + schema | 0/4 | 0/0 | 0 | 0 |
| generated / omission | Stronger schema | 0/4 | 0/0 | 0 | 0 |
| generated / omission | Metadata receipt | 4/4 | 0/0 | 0 | 0 |
| generated / omission | Signature | 4/4 | 0/0 | 0 | 0 |
| generated / omission | Replay | 0/4 | 0/0 | 0 | 0 |
| generated / omission | Witness log | 4/4 | 0/0 | 0 | 0 |

## Limits and verification

- **conformance:** 56 valid, 129 adverse, and 0 adverse cases accepted by every applicable check.
- **generated:** 40 valid, 128 adverse, and 8 adverse cases accepted by every applicable check.
- **development:** 4 valid, 4 adverse, and 1 adverse cases accepted by every applicable check.
- **Generated cases accepted by every applicable check:** `generated/gate/1/resigned`, `generated/gate/2/resigned`, `generated/gate/3/resigned`, `generated/gate/4/resigned`, `generated/control/1/resigned`, `generated/control/2/resigned`, `generated/control/3/resigned`, `generated/control/4/resigned`.
- **Execution or control issues:** 0.
- The generated corpus is template-based. These ratios describe this study's cases.
- The witness models a separately held history at a fixed cutoff. The receipt and detached HMAC use synthetic evidence.
- See `results.json` for the family-by-class matrix and provenance, and `cases.jsonl` for the per-case outcomes.
