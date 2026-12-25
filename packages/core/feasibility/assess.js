// Feasibility (PLAN §8): each dimension is pass, weak or fail, with the numbers behind it. Every threshold is
// stated in the protocol. Availability only: nothing here compares outcomes between groups.
const { validate } = require('../capability/schema');
const { cohortRows, events, mask } = require('./cohort');
const { resources, snapshot } = require('../context/adapter');
const { codingOf } = require('../context/quality');

const shape = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
// A count under 5 can never pass, so a verdict does not tell small counts apart.
const count = shape({ pass: { type: 'integer', minimum: 5 }, weak: { type: 'integer', minimum: 5 } });
const share = shape({ pass: { type: 'number', minimum: 0, maximum: 1 }, weak: { type: 'number', minimum: 0, maximum: 1 } });
const THRESHOLDS = shape({ patients: count, availability: share, uncodedShare: share,
  followUpShare: share, measurableShare: share, events: count, perGroup: count, missingShare: share });

function thresholdProblems(t) {
  const errors = validate(THRESHOLDS, t, 'thresholds');
  if (errors.length) return errors;
  const atMost = new Set(['uncodedShare', 'missingShare']);
  return Object.entries(t).filter(([k, v]) => (atMost.has(k) ? v.pass > v.weak : v.pass < v.weak))
    .map(([k]) => `thresholds.${k}: weak must be the looser limit`);
}

const atLeast = (n, t) => (n >= t.pass ? 'pass' : n >= t.weak ? 'weak' : 'fail');
const atMost = (n, t) => (n <= t.pass ? 'pass' : n <= t.weak ? 'weak' : 'fail');
const ORDER = ['pass', 'weak', 'fail'];
const worst = (list) => list.reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a), 'pass');

// The share of `of` that n is, shown only where the count itself may be shown.
const part = (n, of) => {
  const shown = mask(n, of);
  return { patients: shown, share: typeof shown === 'number' && of ? Math.round((n / of) * 1000) / 1000 : null };
};

function patientDimension({ rows, eligible }, t) {
  return { status: atLeast(eligible.length, t.patients), threshold: t.patients,
    numbers: { withIndex: mask(rows.length), eligible: mask(eligible.length, rows.length) } };
}

// Among eligible patients, who has a usable record of the exposure and outcome elements.
function variableDimension({ eligible, elements }, definition, records, t) {
  const used = [...new Set([definition.exposure.element, definition.outcome.element])];
  const variables = used.map((ref) => {
    const element = elements.get(ref);
    // A threshold or a decline needs a value; presence of a condition is itself the answer.
    const needsValue = element.resourceType === 'Observation';
    let have = 0;
    let otherUnit = 0;
    for (const r of eligible) {
      const found = events(records.get(r.patientId), element);
      if (!needsValue || found.some((e) => e.value !== null)) have += 1;
      else if (found.length) otherUnit += 1;
    }
    const status = atLeast(eligible.length ? have / eligible.length : 0, t.availability);
    return { element: ref, status, ...part(have, eligible.length), otherUnit: mask(otherUnit) };
  });
  return { status: worst(variables.map((v) => v.status)), threshold: t.availability, numbers: { variables } };
}

// Can each concept be identified: does any record carry its codes, and how much of that resource type has no code.
function terminologyDimension({ elements }, all, t) {
  const concepts = [...elements].map(([ref, element]) => {
    const ofType = all.filter((r) => r.resourceType === element.resourceType);
    const uncoded = ofType.filter((r) => !codingOf(r)?.system || !codingOf(r)?.code).length;
    const matched = ofType.filter((r) => (r.code || r.medicationCodeableConcept)?.coding
      ?.some((c) => element.keys.has(`${c.system}|${c.code}`))).length;
    const uncodedShare = ofType.length ? uncoded / ofType.length : 0;
    const status = matched ? atMost(uncodedShare, t.uncodedShare) : 'fail';
    return { element: ref, status, codes: element.keys.size, matchedRecords: mask(matched),
      uncodedShare: Math.round(uncodedShare * 1000) / 1000 };
  });
  return { status: worst(concepts.map((c) => c.status)), threshold: t.uncodedShare, numbers: { concepts } };
}

// Is there enough follow-up among the eligible.
function temporalDimension({ eligible, followed }, definition, t) {
  const status = atLeast(eligible.length ? followed.length / eligible.length : 0, t.followUpShare);
  const days = eligible.map((r) => r.followDays).sort((a, b) => a - b);
  return { status, threshold: t.followUpShare, numbers: { minDays: definition.followUp.minDays,
    followedUp: part(followed.length, eligible.length),
    medianFollowDays: days.length >= 5 ? days[(days.length - 1) >> 1] : null } };
}

// Can the outcome be measured in those at risk of it.
function outcomeDimension({ followed }, t) {
  const atRisk = followed.filter((r) => r.outcome.atRisk).length;
  const measurable = followed.filter((r) => r.outcome.measurable).length;
  return { status: atLeast(atRisk ? measurable / atRisk : 0, t.measurableShare), threshold: t.measurableShare,
    numbers: { atRisk: mask(atRisk, followed.length), measurable: part(measurable, atRisk) } };
}

// Group sizes and the total number of events. Events are never counted per group.
function statisticalDimension({ followed }, t) {
  const usable = followed.filter((r) => r.outcome.measurable);
  const groups = [true, false].map((v) => usable.filter((r) => r.exposed === v).length);
  const events = usable.filter((r) => r.outcome.event).length;
  return { status: worst([atLeast(Math.min(...groups), t.perGroup), atLeast(events, t.events)]),
    threshold: { perGroup: t.perGroup, events: t.events },
    numbers: { exposed: mask(groups[0], usable.length), unexposed: mask(groups[1], usable.length),
      events: mask(events, usable.length) } };
}

// What could invalidate the study: who drops out of it for want of data.
function biasDimension({ eligible, followed }, t) {
  const lost = [
    ['not followed long enough', eligible.length - followed.length, eligible.length],
    ['exposure unknown', followed.filter((r) => r.exposed === null).length, followed.length],
    ['outcome not measurable', followed.filter((r) => r.outcome.atRisk && !r.outcome.measurable).length, followed.length],
  ].map(([reason, n, of]) => ({ reason, status: atMost(of ? n / of : 0, t.missingShare), ...part(n, of) }));
  return { status: worst(lost.map((l) => l.status)), threshold: t.missingShare, numbers: { lost },
    note: 'Observational data: confounding and missingness that depends on health cannot be ruled out here.' };
}

async function dimensions(db, datasetId, definition, thresholds) {
  const built = await cohortRows(db, datasetId, definition);
  const all = await resources(db, datasetId);
  const records = new Map(built.rows.map((r) => [r.patientId, []]));
  for (const r of all) {
    if (r.resourceType !== 'Patient') records.get(r.subject.reference.slice('Patient/'.length))?.push(r);
  }
  return {
    patient: patientDimension(built, thresholds),
    variable: variableDimension(built, definition, records, thresholds),
    terminology: terminologyDimension(built, all, thresholds),
    temporal: temporalDimension(built, definition, thresholds),
    outcome: outcomeDimension(built, thresholds),
    statistical: statisticalDimension(built, thresholds),
    bias: biasDimension(built, thresholds),
  };
}

// Assesses one protocol version on one dataset and keeps the record.
async function assess(db, { versionId, datasetId, userId }) {
  const v = (await db.query('SELECT content FROM protocol_version WHERE id = $1', [versionId])).rows[0];
  if (!v) throw new Error('no such version');
  const { cohort, thresholds } = v.content;
  if (!cohort || !thresholds) throw new Error('the protocol states no cohort definition or thresholds');
  const hash = await snapshot(db, datasetId);
  const found = await dimensions(db, datasetId, cohort, thresholds);
  const result = { verdict: worst(Object.values(found).map((d) => d.status)), dimensions: found };
  const r = await db.query(
    'INSERT INTO feasibility (version_id, snapshot_hash, result, created_by) VALUES ($1,$2,$3,$4) RETURNING id',
    [versionId, hash, JSON.stringify(result), userId]);
  return { id: r.rows[0].id, snapshot: hash, ...result };
}

module.exports = { assess, thresholdProblems, worst, atLeast, atMost, part };
