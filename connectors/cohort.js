// Cohort app connector (PLAN §5.5, §5.7). A short list of analytics. A cohort id is always sent, and the answer is
// used only if the app says it ran on that cohort and that batch. Groups under 5 patients are masked here.
const { ConnectorError } = require('./base');

const SMALL = 5;
// analytic id -> the sections returned. `counts` are its patient counts; `split` marks rows that divide one
// total, where a single hidden row could be worked out from the others.
const PATIENTS = { counts: ['patients'] };
const SPLIT = { counts: ['patients'], split: true };
const ANALYTICS = {
  condition_prevalence: { prevalence: PATIENTS },
  comorbidity: { pairs: { counts: ['patients_both', 'patients_a', 'patients_b'] } },
  ckd_overview: { denominator: PATIENTS, age_sex: SPLIT, comorbidity: SPLIT },
  dm2_control: { bands: SPLIT, at_goal: { counts: ['cohort', 'with_result', 'at_goal'] } },
};

const fail = (code, message) => { throw new ConnectorError('cohort', code, message); };

const small = (n) => n > 0 && n < SMALL;

// Every number in a small group hints at it, so all of them go. A small count reads '<5'.
const hide = (row, counts) => Object.fromEntries(Object.entries(row).map(
  ([k, v]) => [k, typeof v !== 'number' ? v : counts.includes(k) && v < SMALL ? '<5' : null]));

function maskSection(rows, { counts, split }) {
  const hidden = rows.map((row) => {
    const n = counts.map((k) => row[k]);
    if (n.some((x) => typeof x !== 'number')) fail('bad_response', 'a row has no patient count');
    // Too small itself, or two of its counts differ by too few.
    return n.some((x) => x < SMALL) || n.some((x) => n.some((y) => small(x - y)));
  });
  if (split && hidden.filter(Boolean).length === 1) {
    const next = rows.map((r, i) => [r[counts[0]], i]).filter(([, i]) => !hidden[i]).sort((x, y) => x[0] - y[0])[0];
    if (next) hidden[next[1]] = true;
  }
  return rows.map((row, i) => (hidden[i] ? hide(row, counts) : row));
}

async function runAnalytic(conn, { analytic, mode = 'v2', batchId, cohortId }) {
  if (!Object.hasOwn(ANALYTICS, analytic)) fail('config', `analytic ${analytic} is not supported`);
  // Without a cohort id the app applies whichever cohort was last active.
  if (!Number.isInteger(cohortId) || cohortId < 1) fail('config', 'an explicit cohortId is required');
  if (!/^[a-z0-9_]+$/.test(batchId || '')) fail('config', 'batchId must be lower-case letters, digits and _');
  const r = await conn.request('POST', '/api/analytics/catalog/run', {
    body: { id: analytic, mode, args: {}, batchId, cohortId },
  });
  // For a batch it does not have, the app falls back to the cohort's own population.
  const { scope } = r;
  if (scope?.cohort?.id !== cohortId || scope.batches?.length !== 1 || scope.batches[0] !== batchId) {
    fail('scope', 'the app did not run on the cohort and batch asked for');
  }
  const sections = Object.entries(ANALYTICS[analytic]).map(([name, spec]) => {
    const s = r.sections?.find((x) => x.name === name);
    if (!s) fail('bad_response', `no section ${name}`);
    return { name, columns: s.columns, rows: maskSection(s.rows, spec) };
  });
  return {
    analytic, mode, batchId, cohortId, asOf: scope.asOf ?? null,
    patients: scope.patients >= SMALL ? scope.patients : '<5',
    sections,
  };
}

// Rows are matched on their text columns.
const rowKey = (row, columns) => JSON.stringify(columns.map((c) => (typeof row[c] === 'string' ? row[c] : null)));

// Two cohorts of one batch side by side. The app's own compare route returns unmasked counts, so each side is
// run and masked here. Where the sides differ by 1 to 4 patients, the row is hidden on both.
async function compareCohorts(conn, { analytic, mode, batchId, cohortId, otherCohortId }) {
  const a = await runAnalytic(conn, { analytic, mode, batchId, cohortId });
  const b = await runAnalytic(conn, { analytic, mode, batchId, cohortId: otherCohortId });
  const sections = a.sections.map((sa, i) => {
    const { counts } = ANALYTICS[analytic][sa.name];
    const labels = sa.columns.filter((c) => [...sa.rows, ...b.sections[i].rows].some((r) => typeof r[c] === 'string' && !counts.includes(c)));
    const other = new Map(b.sections[i].rows.map((r) => [rowKey(r, labels), r]));
    const rows = sa.rows.map((ra) => {
      const rb = other.get(rowKey(ra, labels)) || null;
      other.delete(rowKey(ra, labels));
      if (!rb) return { a: ra, b: null, difference: null };
      if (counts.some((c) => small(Math.abs(ra[c] - rb[c])))) {
        return { a: hide(ra, counts), b: hide(rb, counts), difference: null };
      }
      const difference = Object.fromEntries(sa.columns.filter((c) => typeof ra[c] === 'number' && typeof rb[c] === 'number')
        .map((c) => [c, Math.round((rb[c] - ra[c]) * 1e6) / 1e6]));
      return { a: ra, b: rb, difference };
    });
    return { name: sa.name, rows: [...rows, ...[...other.values()].map((rb) => ({ a: null, b: rb, difference: null }))] };
  });
  return { analytic, mode: a.mode, batchId, cohorts: [cohortId, otherCohortId], patients: [a.patients, b.patients], sections };
}

// The cohort with no criteria over one batch: "everyone". Saving a cohort makes it the active one,
// so the cohort that was active before is made active again.
async function everyoneCohort(conn, batchId) {
  const name = `vrr-everyone ${batchId}`;
  const population = `batch:${batchId}`;
  const { cohorts } = await conn.request('GET', '/api/cohorts');
  const found = cohorts.find((c) => c.name === name && c.population_scope === population && !c.criteria_sql);
  if (found) return found.id;
  const active = cohorts.find((c) => c.is_active);
  const { cohort } = await conn.request('POST', '/api/cohorts', { body: { name, population_scope: population } });
  const restore = active ? `${active.id}/activate` : `${cohort.id}/deactivate`;
  await conn.request('POST', `/api/cohorts/${restore}`, { body: {} });
  return cohort.id;
}

module.exports = { runAnalytic, compareCohorts, maskSection, everyoneCohort, ANALYTICS, SMALL };
