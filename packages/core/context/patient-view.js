// Patient research data (PLAN §19): timeline, trends, items with no record and similar patients. The record is
// patient-level; similar patients appear only as counts and medians, and nothing about a group under 5.
const { resources } = require('./adapter');
const { codingOf, dateOf } = require('./quality');
const { patientRecord, fillFields, itemRowOf } = require('./patient');
const { currentItems } = require('./content');

const SMALL = 5;
const AGE_SPAN = 5;
const patientOf = (r) => (r.resourceType === 'Patient' ? r.id : r.subject.reference.slice('Patient/'.length));
const keyOf = (r) => { const c = codingOf(r); return c?.code ? `${c.system}|${c.code}` : null; };

function timeline(record) {
  return record.filter((r) => r.resourceType !== 'Patient').map((r) => ({
    date: dateOf(r), resourceType: r.resourceType, code: keyOf(r), display: codingOf(r)?.display || null,
    ...(typeof r.valueQuantity?.value === 'number' && { value: r.valueQuantity.value, unit: r.valueQuantity.unit || null }),
  })).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.code).localeCompare(String(b.code)));
}

// One series per code and unit, so unlike values are never compared. It states the change, not its meaning.
function trends(events) {
  const series = new Map();
  for (const e of events.filter((x) => x.value !== undefined && x.date)) {
    const key = `${e.code}|${e.unit}`;
    const s = series.get(key) || series.set(key, { code: e.code, display: e.display, unit: e.unit, points: [] }).get(key);
    s.points.push({ date: e.date.slice(0, 10), value: e.value });
  }
  return [...series.values()].filter((s) => s.points.length > 1).map((s) => {
    const [first, last] = [s.points[0], s.points.at(-1)];
    return { ...s, change: Math.round((last.value - first.value) * 100) / 100,
      days: Math.round((Date.parse(last.date) - Date.parse(first.date)) / 86_400_000) };
  });
}

const median = (v) => {
  const s = [...v].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};

// Similar: same recorded sex, born within 5 years, and every condition this patient has.
function similar(all, patientId, series) {
  const people = new Map();
  for (const r of all) {
    const p = people.get(patientOf(r)) || people.set(patientOf(r), { record: [], conditions: new Set() }).get(patientOf(r));
    p.record.push(r);
    if (r.resourceType === 'Patient') p.patient = r;
    if (r.resourceType === 'Condition') p.conditions.add(keyOf(r));
  }
  const me = people.get(patientId);
  const year = (p) => Number(p.patient.birthDate?.slice(0, 4));
  const matched = [...people].filter(([id, p]) => id !== patientId && p.patient.gender === me.patient.gender
    && Math.abs(year(p) - year(me)) <= AGE_SPAN && [...me.conditions].every((c) => p.conditions.has(c)));
  const rule = { sameGender: true, bornWithinYears: AGE_SPAN, sharesAllConditions: true };
  if (matched.length < SMALL) return { rule, patients: matched.length ? '<5' : 0, measures: [] };
  const measures = series.map((s) => {
    const latest = matched.map(([, p]) => timeline(p.record)
      .filter((e) => e.code === s.code && e.unit === s.unit && e.value !== undefined).at(-1)?.value)
      .filter((v) => v !== undefined);
    const enough = latest.length >= SMALL;
    return { code: s.code, unit: s.unit, patients: enough ? latest.length : '<5', medianLatest: enough ? median(latest) : null };
  });
  return { rule, patients: matched.length, measures };
}

// item (optional): { role, itemId } gives the context whose unrecorded fields are listed.
async function patientView(db, { datasetId, patientId, item = null }) {
  const record = await patientRecord(db, datasetId, patientId);
  const events = timeline(record);
  const series = trends(events);
  let context = null;
  if (item) {
    const found = (await currentItems(db)).filter((i) => i.role === item.role && i.itemId === item.itemId);
    if (found.length !== 1) throw new Error(`no single item ${item.role} ${item.itemId}`);
    const fields = await fillFields(db, (await itemRowOf(db, found[0])).id, record);
    context = { ...item, draft: found[0].draft,
      noRecord: fields.filter((f) => f.status !== 'recorded').map(({ field, status, reason }) => ({ field, status, reason })) };
  }
  return {
    patientLevel: true, patientId, timeline: events, trends: series, context,
    similar: similar(await resources(db, datasetId), patientId, series),
  };
}

module.exports = { patientView, similar, trends, timeline };
