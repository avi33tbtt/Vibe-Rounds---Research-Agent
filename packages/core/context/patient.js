// What one patient's record holds for an item's coded fields (PLAN §19). It describes what is recorded:
// "no_record" is not "not done". Everything here is about a patient and must not reach a model (R8).
const { currentItems } = require('./content');
const { meanings } = require('./resolver');
const { codingOf } = require('./quality');
const { resources } = require('./adapter');

async function patientRecord(db, datasetId, patientId) {
  const all = (await resources(db, datasetId)).filter((r) => (r.resourceType === 'Patient'
    ? r.id : r.subject?.reference?.slice('Patient/'.length)) === patientId);
  if (!all.length) throw new Error('no such patient in the dataset');
  return all;
}

const codingsOf = (r) => (r.code || r.medicationCodeableConcept)?.coding || [codingOf(r)].filter(Boolean);
const dateOf = (r) => r.effectiveDateTime || r.effectivePeriod?.start || r.onsetDateTime || r.authoredOn
  || r.performedDateTime || r.period?.start || null;

const entryOf = (r) => ({
  resourceType: r.resourceType, date: dateOf(r),
  ...(typeof r.valueQuantity?.value === 'number'
    && { value: r.valueQuantity.value, unit: r.valueQuantity.unit || r.valueQuantity.code || null }),
});

// One entry per field: the latest matching record, or why there is none.
async function fillFields(db, itemRow, record) {
  const { rows } = await db.query('SELECT * FROM content_variable WHERE item_pk = $1 ORDER BY field, code', [itemRow]);
  const fields = new Map();
  for (const v of rows) fields.set(v.field, [...(fields.get(v.field) || []), v]);
  const out = [];
  for (const [field, variables] of fields) {
    const coded = variables.filter((v) => !v.reason);
    if (!coded.length) { out.push({ field, status: 'unusable', reason: variables[0].reason }); continue; }
    const found = new Set();
    let otherUnit = false;
    for (const v of coded) {
      const keys = new Set(await meanings(db, v));
      for (const r of record) {
        if (!codingsOf(r).some((c) => keys.has(`${c.system}|${c.code}`))) continue;
        // A value in another unit is not converted.
        const unit = r.valueQuantity?.unit || r.valueQuantity?.code;
        if (v.unit && unit !== v.unit) otherUnit = true;
        else found.add(r);
      }
    }
    const entries = [...found].map(entryOf).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const codes = coded.map((v) => `${v.system}|${v.code}`);
    if (entries.length) out.push({ field, codes, status: 'recorded', records: entries.length, latest: entries.at(-1) });
    else out.push({ field, codes, status: otherUnit ? 'other_unit' : 'no_record' });
  }
  return out;
}

// How many patients have a record for each field. A count under 5, or one short of everyone by under 5, is masked.
async function fieldCoverage(db, itemRow, all) {
  const byPatient = new Map();
  for (const r of all) {
    const id = r.resourceType === 'Patient' ? r.id : r.subject.reference.slice('Patient/'.length);
    byPatient.set(id, [...(byPatient.get(id) || []), r]);
  }
  const counts = new Map();
  for (const record of byPatient.values()) {
    for (const f of await fillFields(db, itemRow, record)) {
      const at = counts.get(f.field) || counts.set(f.field, { field: f.field, codes: f.codes, patients: 0 }).get(f.field);
      if (f.status === 'unusable') at.reason = f.reason;
      else at.codes = f.codes;
      if (f.status === 'recorded') at.patients += 1;
    }
  }
  const small = (n) => n > 0 && n < 5;
  const total = byPatient.size;
  return [...counts.values()].map((f) => {
    if (f.reason) return { field: f.field, reason: f.reason };
    if (small(f.patients)) return { ...f, patients: '<5' };
    return { ...f, patients: small(total - f.patients) ? null : f.patients };
  });
}

// The observations of a record, as the rule capability reads them.
const observationsOf = (record) => record
  .filter((r) => r.resourceType === 'Observation' && typeof r.valueQuantity?.value === 'number' && dateOf(r))
  .flatMap((r) => (r.code?.coding || []).map((c) => ({
    system: c.system, code: c.code, value: r.valueQuantity.value,
    unit: String(r.valueQuantity.unit || r.valueQuantity.code || ''), date: dateOf(r),
  })));

const itemRowOf = async (db, { role, sha256 }) => (await currentItems(db))
  .find((i) => i.role === role && i.sha256 === sha256);

// Call on anything bound for a model. Patient-level output is refused wherever it is nested.
function assertModelSafe(value) {
  if (!value || typeof value !== 'object') return value;
  if (value.patientLevel === true || value.quality?.patientLevel === true) {
    throw new Error('patient-level output cannot be sent to a model');
  }
  Object.values(value).forEach(assertModelSafe);
  return value;
}

module.exports = { patientRecord, fillFields, fieldCoverage, observationsOf, itemRowOf, assertModelSafe };
