// Cohort app connector (PLAN §5.5, §5.7). One analytic so far. A cohort id is always sent, and the answer is
// used only if the app says it ran on that cohort and that batch. Groups under 5 patients are masked here.
const { ConnectorError } = require('./base');

const SMALL = 5;
// analytic id -> the sections returned. Each must count patients, so that small groups can be masked.
const ANALYTICS = { condition_prevalence: ['prevalence'] };
const LABELS = new Set(['code', 'code_system', 'display']);

const fail = (code, message) => { throw new ConnectorError('cohort', code, message); };

// Every number in a small group hints at it, so all of them go, not only the patient count.
const maskRow = (row) => {
  if (typeof row.patients !== 'number') fail('bad_response', 'a row has no patient count');
  if (row.patients >= SMALL) return row;
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, k === 'patients' ? '<5' : LABELS.has(k) ? v : null]));
};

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
  const sections = ANALYTICS[analytic].map((name) => {
    const s = r.sections?.find((x) => x.name === name);
    if (!s) fail('bad_response', `no section ${name}`);
    return { name, columns: s.columns, rows: s.rows.map(maskRow) };
  });
  return {
    analytic, mode, batchId, cohortId, asOf: scope.asOf,
    patients: scope.patients >= SMALL ? scope.patients : '<5',
    sections,
  };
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

module.exports = { runAnalytic, everyoneCohort, ANALYTICS, SMALL };
