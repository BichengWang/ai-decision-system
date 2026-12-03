const EXPECT = { valid: "accept", adverse: "reject" };
export const CHECKS = {
  hash_schema: "Hash + schema",
  stronger_schema: "Stronger schema",
  receipt: "Metadata receipt",
  signature: "Signature",
  replay: "Replay",
  witness: "Witness log",
};

export function summarize(rows) {
  const groups = new Map();
  for (const row of rows) {
    const { corpus, family, truth, checks } = row;
    for (const [group, keys] of Object.entries({
      corpus: [corpus],
      family: [corpus, family],
      family_and_version: [corpus, family, row.schema_version ?? "unknown"],
      rewrite_class: [corpus, row.class],
      family_and_class: [corpus, family, row.class],
    })) {
      const key = JSON.stringify([group, ...keys]);
      if (!groups.has(key)) groups.set(key, {
        group, keys, valid: 0, adverse: 0, accepted_by_all: 0,
        checks: Object.fromEntries(Object.keys(CHECKS).map((check) => [check, {
          adverse_detected: 0, adverse_applicable: 0, valid_rejected: 0, valid_applicable: 0,
          errors: 0, out_of_scope: 0,
        }])),
      });
      const summary = groups.get(key);
      summary[truth]++;
      const applicable = Object.values(checks).filter(({ outcome }) => outcome !== "out-of-scope");
      if (truth === "adverse" && applicable.length && applicable.every(({ outcome }) => outcome === "accept")) {
        summary.accepted_by_all++;
      }
      for (const [check, { outcome }] of Object.entries(checks)) {
        const count = summary.checks[check];
        if (outcome === "out-of-scope") count.out_of_scope++;
        else if (outcome === "error") count.errors++;
        else {
          count[`${truth}_applicable`]++;
          if (outcome !== EXPECT[truth]) {
            if (truth === "valid") count.valid_rejected++;
          } else if (truth === "adverse") count.adverse_detected++;
        }
      }
    }
  }
  return [...groups.values()];
}

function table(rows) {
  return [
    "| Cohort | Check | Adverse detected | Valid rejected | Out of scope | Errors |",
    "| --- | --- | ---: | ---: | ---: | ---: |",
    ...rows.flatMap(({ keys, checks }) => Object.entries(checks).map(([check, c]) =>
      `| ${keys.join(" / ")} | ${CHECKS[check]} | ${c.adverse_detected}/${c.adverse_applicable} | ${c.valid_rejected}/${c.valid_applicable} | ${c.out_of_scope} | ${c.errors} |`)),
  ];
}

export function renderStudy({ source, issues, summary, rows }) {
  const primary = summary.filter(({ group }) => group === "corpus");
  const generatedClasses = summary.filter(({ group, keys }) => group === "rewrite_class" && keys[0] === "generated");
  const coverage = summary.filter(({ group, keys }) => group === "family_and_version" && keys[0] === "generated");
  const undetected = rows.filter(({ corpus, truth, checks }) =>
    corpus === "generated" && truth === "adverse" &&
    Object.values(checks).filter(({ outcome }) => outcome !== "out-of-scope").every(({ outcome }) => outcome === "accept"));
  return [
    "# Decision record rewrite study baseline", "",
    `Pinned verifier source: \`${source.verifier_commit}\` (Python ${source.python}; Node ${source.node}).`,
    `Protocol SHA-256: \`${source.protocol_sha256}\`.`,
    `Frozen case manifest SHA-256: \`${source.manifest_sha256}\`.`,
    "The three cohorts are reported separately. Development controls reproduce the earlier eight cases.",
    "Denominators exclude out-of-scope checks and execution errors.", "",
    "## Results by corpus", "", ...table(primary), "",
    "## Generated corpus coverage", "",
    "| Family | Claimed schema version | Rewrite classes covered |",
    "| --- | --- | --- |",
    ...coverage.map(({ keys: [, family, version] }) => {
      const classes = new Set(rows.filter((row) => row.corpus === "generated" &&
        row.family === family && (row.schema_version ?? "unknown") === version && row.truth === "adverse")
        .map((row) => row.class));
      return `| ${family} | ${version} | ${[...classes].join(", ")} |`;
    }),
    "",
    "Family, version and rewrite combinations absent from this coverage are out of scope for the generated corpus.",
    "",
    "## Results by generated rewrite class", "", ...table(generatedClasses), "",
    "## Limits and verification", "",
    ...primary.map(({ keys, valid, adverse, accepted_by_all: missed }) =>
      `- **${keys[0]}:** ${valid} valid, ${adverse} adverse, and ${missed} adverse cases accepted by every applicable check.`),
    `- **Generated cases accepted by every applicable check:** ${undetected.length ? undetected.map(({ id }) => `\`${id}\``).join(", ") : "none"}.`,
    `- **Execution or control issues:** ${issues.length}.`,
    ...issues.map(({ case: id, reason }) => `  - \`${id}\` — ${reason}`),
    "- The generated corpus is template-based. These ratios describe this study's cases.",
    "- The witness models a separately held history at a fixed cutoff. The receipt and detached HMAC use synthetic evidence.",
    "- See `results.json` for the family-by-class matrix and provenance, and `cases.jsonl` for the per-case outcomes.", "",
  ].join("\n");
}
