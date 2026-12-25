// Cohort definition (PLAN §8, §12): eligibility, exposure, outcome and follow-up over pinned element versions.
// Deterministic, counts only. Thresholds come from the definition, which the protocol carries and a user
// approves; none is built in (R10).
const { validate } = require('../capability/schema');
const { getElement } = require('../context/terminology');
const { resources, datasetRow } = require('../context/adapter');
const { dateOf } = require('../context/quality');

const SMALL = 5;
const DAY = 86_400_000;
const shape = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });
const ref = { type: 'string', pattern: '^[a-z][a-z0-9_]{1,63}@[1-9][0-9]*$' };
const op = { enum: ['<', '<=', '>', '>='] };
const OPS = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b };

const CRITERION = shape({ element: ref, op, value: { type: 'number' } }, ['element']);
const SCHEMA = shape({
  index: ref,
  baselineDays: { type: 'integer', minimum: 0, maximum: 3650 },
  include: { type: 'array', items: CRITERION },
  exclude: { type: 'array', items: CRITERION },
  age: shape({ min: { type: 'integer', minimum: 0 }, max: { type: 'integer', minimum: 0 } }, []),
  exposure: CRITERION,
  outcome: shape({ element: ref, kind: { enum: ['decline', 'threshold', 'occurrence'] },
    percent: { type: 'number', minimum: 1, maximum: 100 }, op, value: { type: 'number' } }, ['element', 'kind']),
  followUp: shape({ minDays: { type: 'integer', minimum: 1, maximum: 36500 } }, ['minDays']),
}, ['index', 'include', 'exclude', 'exposure', 'outcome', 'followUp']);

function definitionProblems(d) {
  const errors = validate(SCHEMA, d, 'cohort');
  if (errors.length) return errors;
  for (const c of [...d.include, ...d.exclude, d.exposure]) {
    if ((c.op === undefined) !== (c.value === undefined)) errors.push('cohort: a threshold needs both op and value');
  }
  const o = d.outcome;
  if (o.kind === 'decline' && o.percent === undefined) errors.push('cohort.outcome: decline needs percent');
  if (o.kind === 'threshold' && (o.op === undefined || o.value === undefined)) {
    errors.push('cohort.outcome: threshold needs op and value');
  }
  return errors;
}

// ref -> the element and every code that means it, including mapped codes.
async function loadElements(db, definition) {
  const d = definition;
  const refs = new Set([d.index, d.exposure.element, d.outcome.element, ...[...d.include, ...d.exclude].map((c) => c.element)]);
  const out = new Map();
  for (const r of refs) {
    const element = await getElement(db, r);
    const keys = new Set(element.codes.map((c) => `${c.system}|${c.code}`));
    for (const c of element.codes) {
      const { rows } = await db.query('SELECT from_system, from_code FROM code_mapping WHERE to_system=$1 AND to_code=$2',
        [c.system, c.code]);
      rows.forEach((m) => keys.add(`${m.from_system}|${m.from_code}`));
    }
    out.set(r, { ...element, keys });
  }
  return out;
}

// A patient's records of an element, oldest first. A value in another unit is not converted and reads as null.
function events(record, element) {
  return record.filter((r) => r.resourceType === element.resourceType
      && (r.code || r.medicationCodeableConcept)?.coding?.some((c) => element.keys.has(`${c.system}|${c.code}`)))
    .map((r) => {
      const q = r.valueQuantity;
      const same = typeof q?.value === 'number' && (!element.unit || (q.unit || q.code) === element.unit);
      return { date: dateOf(r), value: same ? q.value : null };
    })
    .filter((e) => e.date)
    .sort((a, b) => a.date.localeCompare(b.date));
}

const plusDays = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

// true, false, or null where a threshold cannot be judged for lack of a value.
function judge(criterion, baseline) {
  if (!criterion.op) return baseline.length > 0;
  const latest = baseline.filter((e) => e.value !== null).at(-1);
  return latest ? OPS[criterion.op](latest.value, criterion.value) : null;
}

function outcomeOf(o, all, cutoff) {
  const after = all.filter((e) => e.date > cutoff);
  const before = all.filter((e) => e.date <= cutoff);
  if (o.kind === 'occurrence') {
    if (before.length) return { atRisk: false, measurable: false, event: null };
    return { atRisk: true, measurable: true, event: after[0]?.date || null, until: null };
  }
  const values = after.filter((e) => e.value !== null);
  const until = values.at(-1)?.date || null;
  if (o.kind === 'threshold') {
    const start = before.filter((e) => e.value !== null).at(-1);
    if (start && OPS[o.op](start.value, o.value)) return { atRisk: false, measurable: false, event: null };
    return { atRisk: true, measurable: values.length > 0, until,
      event: values.find((e) => OPS[o.op](e.value, o.value))?.date || null };
  }
  const start = before.filter((e) => e.value !== null).at(-1);
  if (!start || start.value <= 0 || !values.length) return { atRisk: true, measurable: false, event: null };
  const limit = start.value * (1 - o.percent / 100);
  return { atRisk: true, measurable: true, event: values.find((e) => e.value <= limit)?.date || null,
    until, baseline: start.value, last: values.at(-1).value };
}

// One row per patient who reaches the index event. Patient-level: it stays inside the engine.
function buildRows(definition, elements, all) {
  const patients = new Map();
  for (const r of all) {
    const id = r.resourceType === 'Patient' ? r.id : r.subject.reference.slice('Patient/'.length);
    const p = patients.get(id) || patients.set(id, { record: [] }).get(id);
    if (r.resourceType === 'Patient') p.patient = r;
    else p.record.push(r);
  }
  const rows = [];
  for (const [patientId, { patient, record }] of [...patients].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const index = events(record, elements.get(definition.index))[0]?.date;
    if (!index) continue;
    const cutoff = plusDays(index, definition.baselineDays || 0);
    const base = (c) => judge(c, events(record, elements.get(c.element)).filter((e) => e.date <= cutoff));
    const age = patient.birthDate ? Math.floor((Date.parse(index) - Date.parse(patient.birthDate)) / DAY / 365.25) : null;
    const ageOk = !definition.age || (age !== null && age >= (definition.age.min ?? 0) && age <= (definition.age.max ?? 200));
    // An inclusion that cannot be judged is not met; an exclusion that cannot be judged does not exclude.
    const included = ageOk && definition.include.every((c) => base(c) === true);
    const excluded = definition.exclude.some((c) => base(c) === true);
    const last = record.map(dateOf).filter(Boolean).sort().at(-1) || index;
    const outcome = outcomeOf(definition.outcome, events(record, elements.get(definition.outcome.element)), cutoff);
    if (definition.outcome.kind === 'occurrence') outcome.until = last.slice(0, 10);
    rows.push({
      patientId, index, age, gender: patient.gender || null, included, excluded,
      followDays: Math.round((Date.parse(last) - Date.parse(index)) / DAY),
      exposed: base(definition.exposure),
      outcome,
    });
  }
  return { total: patients.size, rows };
}

async function cohortRows(db, datasetId, definition) {
  const errors = definitionProblems(definition);
  if (errors.length) throw new Error(errors.join('; '));
  await datasetRow(db, datasetId);
  const elements = await loadElements(db, definition);
  const built = buildRows(definition, elements, await resources(db, datasetId));
  const eligible = built.rows.filter((r) => r.included && !r.excluded);
  const followed = eligible.filter((r) => r.followDays >= definition.followUp.minDays);
  return { ...built, eligible, followed, elements };
}

// A count, unless it or what it leaves out of `of` is 1 to 4.
function mask(n, of = n) {
  if (n > 0 && n < SMALL) return '<5';
  return of - n > 0 && of - n < SMALL ? null : n;
}

// Attrition and availability. Outcome events are not split by exposure: that would be an effect estimate.
async function cohortCounts(db, datasetId, definition) {
  const { total, rows, eligible, followed } = await cohortRows(db, datasetId, definition);
  const n = followed.length;
  const exposed = followed.filter((r) => r.exposed === true).length;
  const unexposed = followed.filter((r) => r.exposed === false).length;
  const atRisk = followed.filter((r) => r.outcome.atRisk).length;
  const measurable = followed.filter((r) => r.outcome.measurable).length;
  return {
    patients: mask(total),
    withIndex: mask(rows.length, total),
    eligible: mask(eligible.length, rows.length),
    followedUp: mask(n, eligible.length),
    exposure: { exposed: mask(exposed, n), unexposed: mask(unexposed, n), unknown: mask(n - exposed - unexposed, n) },
    outcome: { atRisk: mask(atRisk, n), measurable: mask(measurable, atRisk),
      events: mask(followed.filter((r) => r.outcome.event).length, measurable) },
  };
}

module.exports = { definitionProblems, cohortRows, cohortCounts, loadElements, events, mask, SMALL };
