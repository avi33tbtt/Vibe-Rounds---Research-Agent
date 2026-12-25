// Results of a run (PLAN §7): descriptive, comparative, longitudinal, missingness and sensitivity. All counted
// here from the approved definition. A cell that is, or leaves out, 1 to 4 patients is masked, on both sides
// of a comparison, so it cannot be worked out from a total.
const { cohortRows, events, mask, SMALL } = require('../feasibility/cohort');
const { resources } = require('../context/adapter');
const { analysable } = require('./feeds');

const BIN_DAYS = 182;
const GROUPS = [['exposed', true], ['unexposed', false]];
const round = (n) => Math.round(n * 1000) / 1000;
const median = (v) => {
  const s = [...v].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};

// If any cell of a row of groups is hidden, the others are too.
function together(cells, hidden) {
  const any = cells.some(hidden);
  return (value) => (any ? null : value);
}

function descriptive(followed) {
  const groups = GROUPS.map(([group, v]) => [group, followed.filter((r) => r.exposed === v)]);
  return Object.fromEntries(groups.map(([group, rows]) => {
    const enough = rows.length >= SMALL;
    const ages = rows.map((r) => r.age).filter((a) => a !== null);
    return [group, {
      patients: mask(rows.length, followed.length),
      medianAge: ages.length >= SMALL ? median(ages) : null,
      female: enough ? mask(rows.filter((r) => r.gender === 'female').length, rows.length) : null,
      medianFollowDays: enough ? median(rows.map((r) => r.followDays)) : null,
    }];
  }));
}

function comparative(followed) {
  const usable = analysable(followed);
  const cells = GROUPS.map(([group, v]) => {
    const rows = usable.filter((r) => r.exposed === v);
    const n = rows.length;
    const count = rows.filter((r) => r.outcome.event).length;
    return { group, n, count, patients: mask(n, followed.filter((r) => r.exposed === v).length), events: mask(count, n) };
  });
  const gate = together(cells, (c) => typeof c.events !== 'number' || c.n < SMALL);
  return Object.fromEntries(cells.map((c) => [c.group, {
    patients: c.patients, events: gate(c.events), proportion: gate(c.n ? round(c.count / c.n) : null),
  }]));
}

// The mean outcome value by half-year from the index, each patient counted once per period.
function longitudinal(rows, element, records) {
  const bins = new Map();
  for (const r of analysable(rows)) {
    const mine = new Map();
    for (const e of events(records.get(r.patientId), element)) {
      const days = (Date.parse(e.date) - Date.parse(r.index)) / 86_400_000;
      if (e.value === null || days < 0) continue;
      const bin = Math.floor(days / BIN_DAYS);
      mine.set(bin, [...(mine.get(bin) || []), e.value]);
    }
    for (const [bin, values] of mine) {
      const at = bins.get(bin) || bins.set(bin, { exposed: [], unexposed: [] }).get(bin);
      at[r.exposed ? 'exposed' : 'unexposed'].push(values.reduce((a, b) => a + b, 0) / values.length);
    }
  }
  return [...bins].sort(([a], [b]) => a - b).map(([bin, at]) => {
    const gate = together(Object.values(at), (v) => v.length < SMALL);
    return { fromDay: bin * BIN_DAYS, ...Object.fromEntries(Object.entries(at).map(([group, v]) => [group, {
      patients: gate(v.length), mean: gate(v.length ? round(v.reduce((a, b) => a + b, 0) / v.length) : null),
    }])) };
  });
}

function missingness({ eligible, followed }) {
  return {
    notFollowedLongEnough: mask(eligible.length - followed.length, eligible.length),
    exposureUnknown: mask(followed.filter((r) => r.exposed === null).length, followed.length),
    outcomeNotMeasurable: mask(followed.filter((r) => r.outcome.atRisk && !r.outcome.measurable).length, followed.length),
    notAtRisk: mask(followed.filter((r) => !r.outcome.atRisk).length, followed.length),
  };
}

// The definition with one declared change.
const variant = (cohort, v) => ({
  ...cohort,
  ...(v.baselineDays !== undefined && { baselineDays: v.baselineDays }),
  ...(v.minDays !== undefined && { followUp: { minDays: v.minDays } }),
  ...(v.percent !== undefined && { outcome: { ...cohort.outcome, percent: v.percent } }),
});

// Two sets of patients that differ by 1 to 4 would give those patients away, so the later one is withheld.
const close = (a, b) => {
  const [x, y] = [new Set(a), new Set(b)];
  const n = [...x].filter((i) => !y.has(i)).length + [...y].filter((i) => !x.has(i)).length;
  return n > 0 && n < SMALL;
};

async function sensitivity(db, datasetId, cohort, variants) {
  const ids = (built) => analysable(built.followed).map((r) => `${r.patientId}:${r.exposed}:${Boolean(r.outcome.event)}`);
  const shown = [ids(await cohortRows(db, datasetId, cohort))];
  const out = [];
  for (const v of variants) {
    const built = await cohortRows(db, datasetId, variant(cohort, v));
    const mine = ids(built);
    if (shown.some((s) => close(s, mine))) out.push({ name: v.name, withheld: 'differs from another run by under 5' });
    else { out.push({ name: v.name, change: v, comparative: comparative(built.followed) }); shown.push(mine); }
  }
  return out;
}

async function result(db, datasetId, content, kind) {
  if (kind === 'sensitivity') return sensitivity(db, datasetId, content.cohort, content.sensitivity);
  const built = await cohortRows(db, datasetId, content.cohort);
  if (kind === 'descriptive') return descriptive(built.followed);
  if (kind === 'comparative') return comparative(built.followed);
  if (kind === 'missingness') return missingness(built);
  const records = new Map(built.rows.map((r) => [r.patientId, []]));
  for (const r of await resources(db, datasetId)) {
    if (r.resourceType !== 'Patient') records.get(r.subject.reference.slice('Patient/'.length))?.push(r);
  }
  return longitudinal(built.followed, built.elements.get(content.cohort.outcome.element), records);
}

module.exports = { result, descriptive, comparative, longitudinal, missingness, close };
