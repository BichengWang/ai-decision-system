import { isDeepStrictEqual as equal } from "node:util";
import { decodeUtf8, parseJson } from "./json.mjs";

const entries = Object.entries;
const keys = Object.keys;
const sameKeys = (a, b) => equal(keys(a).sort(), keys(b).sort());
const unique = (values) => new Set(values).size === values.length;
const own = (value, key) => Object.hasOwn(value, key);
const first = (value, names) => names.find((name) => value[name] !== undefined && value[name] !== null);
const rule = (id, family, check) => ({ id, family, check });

// STORED-RELATION rules only; the caller applies the strict hash + schema baseline first.
// Field reads and the complete rule definitions are pinned in COMPARATOR_PROTOCOL.md.
export const STORED_RELATION_RULES = [
  rule("G1", "gate", ({ record: r }) =>
    r.experiment === (r.input.experiment ?? "unnamed") &&
    equal(r.policy, { alpha: 0.05, srm_alpha: 0.001, power: 0.8, ...r.input.policy }) &&
    r.sample_ratio.control_units === r.input.arms.control.units &&
    r.sample_ratio.treatment_units === r.input.arms.treatment.units &&
    r.sample_ratio.expected_treatment_share === (r.input.assignment?.expected_treatment_share ?? 0.5) &&
    own(r, "sequential") === own(r.policy, "sequential") &&
    (!r.sequential || r.sequential.planned_units === r.policy.sequential.planned_units) &&
    r.metrics.every((m) => m.mde_basis === (r.sequential
      ? "current_look_normal_approximation" : "fixed_horizon_normal_approximation"))),
  rule("G2", "gate", ({ record: r }) => {
    const names = r.metrics.map((m) => m.metric);
    return unique(names) && equal([...names].sort(), keys(r.input.metrics).sort()) &&
      r.metrics.filter((m) => m.role === "primary").length === 1 &&
      r.metrics.every((m) => {
        const spec = r.input.metrics[m.metric];
        return !!spec && ["role", "type", "direction"].every((key) => m[key] === spec[key]) &&
          (m.role !== "guardrail" || m.margin === spec.margin);
      });
  }),
  rule("G3", "gate", ({ record: r }) => {
    const { control, treatment } = r.input.arms;
    return [control, treatment].every((arm) => sameKeys(arm.metrics, r.input.metrics) &&
      entries(r.input.metrics).every(([name, spec]) => spec.type !== "proportion" ||
        arm.metrics[name].successes <= arm.units)) &&
      keys(r.input.metrics).every((name) => own(control.metrics[name], "covariate") ===
        own(treatment.metrics[name], "covariate"));
  }),
  rule("G4", "gate", ({ record: r }) =>
    r.sample_ratio.pass === (r.sample_ratio.p_value >= r.policy.srm_alpha)),
  rule("G5", "gate", ({ record: r }) => r.metrics.every((m) => {
    const [lo, hi] = m.improvement_bounds;
    const status = m.se === 0 ? "INCONCLUSIVE"
      : m.role === "primary" ? (lo > 0 ? "IMPROVED" : hi < 0 ? "DEGRADED" : "INCONCLUSIVE")
        : hi < 0 && m.improvement < -m.margin ? "BREACH" : lo > -m.margin ? "NON_INFERIOR" : "INCONCLUSIVE";
    return m.se >= 0 && m.mde >= 0 && m.z >= 0 && lo <= m.improvement && m.improvement <= hi &&
      m.improvement === (m.direction === "increase" ? m.diff : -m.diff) && m.status === status;
  })),
  rule("G6", "gate", ({ record: r }) => {
    const primary = r.metrics.find((m) => m.role === "primary");
    const guards = r.metrics.filter((m) => m.role === "guardrail");
    return r.decision === (!r.sample_ratio.pass ? "INVALID"
      : primary?.status === "DEGRADED" || guards.some((m) => m.status === "BREACH") ? "ROLLBACK"
        : primary?.status === "IMPROVED" && guards.every((m) => m.status === "NON_INFERIOR") ? "SHIP" : "HOLD");
  }),
  rule("G7", "gate", ({ record: r }) => {
    // Each stated reason names a stored status; the numbers printed inside a reason are not checked.
    const primary = r.metrics.find((m) => m.role === "primary")?.status;
    const guards = (status) => r.metrics.filter((m) => m.role === "guardrail" && m.status === status).map((m) => m.metric).sort();
    const expected = r.decision === "INVALID" ? ["sample-ratio mismatch"]
      : r.decision === "ROLLBACK" ? [...(primary === "DEGRADED" ? ["primary metric degraded"] : []),
        ...guards("BREACH").map((name) => `guardrail ${name} breached its margin`)]
        : r.decision === "SHIP" ? ["primary metric improved and all guardrails are non-inferior"]
          : [...(primary === "IMPROVED" ? [] : ["primary metric is inconclusive"]),
            ...guards("INCONCLUSIVE").map((name) => `guardrail ${name} is inconclusive`),
            ...(r.sequential?.information_fraction >= 1 ? ["planned sample size reached without a decision"] : [])];
    const reading = r.input.source?.reading;
    if (reading && reading.decision !== r.decision) {
      expected.push(`own statistics read as ${reading.decision}; expgate decided ${r.decision}`,
        ...reading.differences.map((line) => `policy difference: ${line}`));
    }
    return r.reasons.length === expected.length && r.reasons.every((reason, i) => reason.includes(expected[i]));
  }),
  rule("A1", "answer", ({ record: r }) => equal(r.id, r.response.id ?? null) &&
    (!own(r.response, "model") || equal(r.model, r.response.model)) && equal(r.usage, r.response.usage ?? {})),
  rule("A2", "answer", ({ record: r }) => sameKeys(r.answers, r.questions) &&
    entries(r.answers).every(([name, a]) => a.type === "refusal" || a.type === r.questions[name].type)),
  rule("A3", "answer", ({ record: r }) => entries(r.answers).every(([name, a]) => a.type !== "choice" ||
    (r.questions[name]?.type === "choice" && own(r.questions[name].criteria, a.choice) &&
      keys(a.probabilities).every((label) => own(r.questions[name].criteria, label))))),
  rule("A4", "answer", ({ record: r }) => entries(r.answers).every(([name, a]) => a.type !== "score" ||
    (equal(a.levels, r.questions[name]?.criteria) && a.levels.includes(a.level) &&
      a.probabilities.length === a.levels.length && a.score >= 0 && a.score <= a.levels.length - 1))),
  rule("A5", "answer", ({ record: r }) => {
    // Inspect already structured fields only. Absent fields and embedded model text are not parsed.
    const raw = r.response.answers;
    if (!raw || typeof raw !== "object") return true;
    return entries(r.answers).every(([name, a]) => {
      const entry = Array.isArray(raw) ? raw.find((item) => item?.name === name) : raw[name];
      if (!entry || typeof entry !== "object" || a.type === "refusal") return true;
      const names = a.type === "noul" ? ["noul", "probability", "predicate", "value"]
        : a.type === "choice" ? ["choice", "value", "label"] : ["score"];
      const key = first(entry, names);
      return key === undefined || equal(a[a.type === "noul" ? "probability" : a.type], entry[key]);
    });
  }),
  rule("E1", "jevEvaluation", ({ record: r, provenance: p, responses }) => {
    const models = responses.map((row) => row.response?.model).filter((model) => typeof model === "string" && model);
    return r.schema_version === p.schema_version && r.source === p.response_mode &&
      r.produced_by.version === r.jevdecision_version &&
      (!models.length || !models.every((model) => model === models[0]) || r.model === models[0]);
  }),
  rule("E2", "jevEvaluation", ({ record: r, cases, responses }) =>
    unique(cases.map((c) => c.id)) && unique(responses.map((c) => c.id)) && unique(r.errors.map((e) => e.id)) &&
    cases.every((c) => typeof c.id === "string" && c.id.length > 0) &&
    responses.every((row) => cases.some((c) => c.id === row.id)) &&
    equal(r.errors, cases.filter((c) => own(c, "error")).map(({ id, error }) => ({ id, error })))),
  rule("E3", "jevEvaluation", ({ record: r, cases }) => r.cases === cases.length &&
    r.answered === cases.filter((c) => !own(c, "error")).length &&
    entries(r.questions).every(([name, m]) =>
      m.n === cases.filter((c) => own(c.questions ?? {}, name)).length &&
      m.refusals === cases.filter((c) => c.questions?.[name]?.refused === true).length)),
  rule("E4", "jevEvaluation", ({ record: r, questions, cases }) => sameKeys(r.questions, questions) &&
    entries(r.questions).every(([name, m]) => m.type === questions[name].type) &&
    cases.every((c) => entries(c.questions ?? {}).every(([name, result]) => {
      const q = questions[name];
      if (!q) return false;
      const labels = q.type === "choice" ? keys(q.criteria) : q.criteria;
      return (q.type === "noul" ? typeof result.expected === "boolean" : labels.includes(result.expected)) &&
        (result.refused === true
          ? result.predicted === null && result.probability === null && result.correct === false
          : result.correct === equal(result.expected, result.predicted) &&
            (q.type === "noul" ? result.predicted === (result.probability >= 0.5) : labels.includes(result.predicted)));
    }))),
  rule("E5", "jevEvaluation", ({ record: r, requirements }) => {
    const declared = [["error_rate", "max", requirements.max_error_rate ?? 0],
      ...entries(requirements.questions ?? {}).flatMap(([name, metrics]) => entries(metrics).flatMap(([metric, bounds]) =>
        entries(bounds).map(([bound, limit]) => [`${name}.${metric}`, bound, limit])))];
    return r.requirements.length === declared.length && unique(r.requirements.map((c) => `${c.check}/${c.bound}`)) &&
      r.requirements.every((c) => {
        const [name, metric] = c.check.split(".");
        const value = c.check === "error_rate" ? r.error_rate : r.questions[name]?.[metric] ?? null;
        return equal(c.value, value) && declared.some((d) => equal(d, [c.check, c.bound, c.limit]));
      });
  }),
  rule("E6", "jevEvaluation", ({ record: r }) => r.requirements.every((c) =>
    c.pass === (c.value !== null && (c.bound === "min" ? c.value >= c.limit : c.value <= c.limit)))),
  rule("E7", "jevEvaluation", ({ record: r }) => r.status ===
    (r.requirements.some((c) => !c.pass) ? "FAIL" : r.requirements.some((c) => c.check !== "error_rate") ? "PASS" : "UNGATED")),
  rule("E8", "jevEvaluation", ({ record: r, provenance: p, calibration: c, cases, questions }) => {
    if (r.schema_version !== 3) return true;
    return r.calibration.method === c.method &&
      r.calibration.sha256 === p.outputs["calibration.json"].sha256 &&
      r.calibration.role === (p.inputs.calibration === null ? "fitted" : "applied") &&
      (r.calibration.role !== "applied" || (r.calibration.sha256 === p.inputs.calibration.sha256 &&
        cases.every((row) => !c.fitted_on.case_ids.includes(row.id)))) &&
      entries(c.questions).every(([name, q]) => own(questions, name) && q.type === questions[name].type &&
        q.positives <= q.n && (c.method !== "isotonic" || (q.map.x.length === q.map.y.length &&
          q.map.x.every((x, i, xs) => i === 0 || xs[i - 1] < x) &&
          q.map.y.every((y, i, ys) => i === 0 || ys[i - 1] <= y))));
  }),
];

export function storedRelationReasons(family, documents) {
  const rules = STORED_RELATION_RULES.filter((r) => r.family === family);
  if (!rules.length) throw new Error(`unsupported stored-relation family ${family}`);
  return rules.filter((r) => !r.check(documents)).map((r) => r.id);
}

export async function readRelationDocuments(family, read) {
  const json = async (name) => parseJson(decodeUtf8(await read(name)));
  if (family !== "jevEvaluation") return { record: await json(".") };
  const record = await json("evaluation.json");
  const provenance = await json("provenance.json");
  const rows = async (name) => decodeUtf8(await read(name)).split("\n").filter((line) => line.trim()).map((line) => {
    const row = parseJson(line);
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error(`${name}: expected object row`);
    return row;
  });
  return { record, provenance, questions: await json("questions.json"),
    requirements: provenance.inputs.requirements === null ? {} : await json("requirements.json"),
    cases: await rows("cases.jsonl"), responses: await rows("responses.jsonl"),
    calibration: record.schema_version === 3 ? await json("calibration.json") : null };
}
