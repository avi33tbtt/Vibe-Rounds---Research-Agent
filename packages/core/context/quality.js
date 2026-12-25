// Coverage and quality measures on a dataset (PLAN §8). Counts only: no patient ids and no values leave here.
const { resources, datasetRow } = require('./adapter');

const CLINICAL_DATE = { Condition: 'onsetDateTime', Observation: 'effectiveDateTime', MedicationRequest: 'authoredOn',
  Procedure: 'performedDateTime', Encounter: 'period' };

const codingOf = (r) => (r.code || r.medicationCodeableConcept)?.coding?.[0];
// A record with no code can still be matched by its text, once a person has mapped that text to a code.
const TEXT_SYSTEM = 'urn:vrr:text';
const textKey = (text) => String(text).trim().replace(/\s+/g, ' ').toLowerCase();
const codesOf = (r) => {
  const concept = r.code || r.medicationCodeableConcept;
  const coded = (concept?.coding || []).filter((c) => c.system && c.code);
  if (coded.length || typeof concept?.text !== 'string') return coded;
  return [{ system: TEXT_SYSTEM, code: textKey(concept.text) }];
};
const dateOf = (r) => {
  const d = r.resourceType === 'Encounter' ? r.period?.start : r[CLINICAL_DATE[r.resourceType]];
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null;
};

// asOf is passed in, so the same data always gives the same answer.
function measure(all, { asOf }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf || '')) throw new Error('asOf (YYYY-MM-DD) is required');
  const born = new Map(all.filter((r) => r.resourceType === 'Patient').map((r) => [r.id, r.birthDate || null]));
  const issues = { patientsWithoutBirthDate: 0, patientsWithoutGender: 0, uncoded: 0, undated: 0, beforeBirth: 0,
    afterAsOf: 0, observationsWithoutValue: 0, valuesWithoutUnit: 0, duplicateObservations: 0 };
  const elements = new Map();
  const seen = new Set();
  for (const r of all) {
    if (r.resourceType === 'Patient') {
      if (!r.birthDate) issues.patientsWithoutBirthDate += 1;
      if (!r.gender) issues.patientsWithoutGender += 1;
      continue;
    }
    const patient = r.subject.reference.slice('Patient/'.length);
    const c = codingOf(r);
    const date = dateOf(r);
    if (!c?.system || !c.code) issues.uncoded += 1;
    if (!date) issues.undated += 1;
    else if (born.get(patient) && date < born.get(patient)) issues.beforeBirth += 1;
    else if (date > asOf) issues.afterAsOf += 1;
    if (r.resourceType === 'Observation') {
      const q = r.valueQuantity;
      if (!Number.isFinite(q?.value) && !r.valueString && !r.valueCodeableConcept) issues.observationsWithoutValue += 1;
      else if (q && !q.unit && !q.code) issues.valuesWithoutUnit += 1;
      const key = JSON.stringify([patient, c?.system, c?.code, r.effectiveDateTime, q?.value, q?.unit]);
      if (seen.has(key)) issues.duplicateObservations += 1;
      seen.add(key);
    }
    if (!c?.code) continue;
    const key = `${r.resourceType}|${c.system || ''}|${c.code}`;
    const e = elements.get(key) || elements.set(key, { resourceType: r.resourceType, system: c.system || null,
      code: c.code, display: c.display || null, records: 0, who: new Map() }).get(key);
    e.records += 1;
    (e.who.get(patient) || e.who.set(patient, []).get(patient)).push(date);
  }

  const patients = born.size;
  const coverage = [...elements.keys()].sort().map((key) => {
    const { who, ...e } = elements.get(key);
    const spans = [...who.values()].map((d) => d.filter(Boolean).sort())
      .filter((d) => d.length > 1).map((d) => (Date.parse(d.at(-1)) - Date.parse(d[0])) / 86_400_000).sort((a, b) => a - b);
    return { ...e, patients: who.size, share: patients ? who.size / patients : 0, patientsWithRepeats: spans.length,
      medianSpanDays: spans.length ? (spans[(spans.length - 1) >> 1] + spans[spans.length >> 1]) / 2 : null };
  });
  return { patients, coverage, issues };
}

async function quality(db, datasetId, options) {
  await datasetRow(db, datasetId);
  return measure(await resources(db, datasetId), options);
}

module.exports = { measure, quality, codingOf, dateOf, codesOf, textKey, TEXT_SYSTEM };
