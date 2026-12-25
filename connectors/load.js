// Puts a dataset into an app and checks that the app holds the same (PLAN §12). No app reports a content hash,
// so: the dataset is re-hashed here, the batch is named after that hash, and the app's counts must match.
// A mismatch throws, which stops whatever was going to run.
const adapter = require('../packages/core/context/adapter');
const { ConnectorError } = require('./base');
const { runAnalytic, everyoneCohort, SMALL } = require('./cohort');

const batchFor = (snapshot) => `vrr_${snapshot.slice(0, 16)}`;

// What the engine holds, in the app's terms.
function expected(resources) {
  const of = (type) => resources.filter((r) => r.resourceType === type);
  const conditions = new Map();
  for (const c of of('Condition')) {
    for (const code of new Set((c.code?.coding || []).map((x) => x.code))) {
      const at = conditions.get(code) || { patients: new Set(), records: 0 };
      at.patients.add(c.subject.reference);
      at.records += 1;
      conditions.set(code, at);
    }
  }
  return {
    totals: {
      patients: of('Patient').length, conditions: of('Condition').length,
      observations: of('Observation').length, medications: of('MedicationRequest').length, skipped: 0,
    },
    conditions,
  };
}

function compare(app, what, held, wanted) {
  if (held !== wanted) throw new ConnectorError(app, 'mismatch', `${what}: the app has ${held}, the dataset has ${wanted}`);
}

const masked = (n) => (n >= SMALL ? n : '<5');

async function verifyCohort(conn, batchId, want) {
  const cohortId = await everyoneCohort(conn, batchId);
  const r = await runAnalytic(conn, { analytic: 'condition_prevalence', batchId, cohortId });
  compare('cohort', 'patients', r.patients, masked(want.totals.patients));
  const rows = r.sections[0].rows;
  compare('cohort', 'condition codes', rows.length, want.conditions.size);
  for (const row of rows) {
    const at = want.conditions.get(row.code);
    compare('cohort', `patients with ${row.code}`, row.patients, at && masked(at.patients.size));
    if (row.records !== null) compare('cohort', `records of ${row.code}`, row.records, at.records);
  }
  return cohortId;
}

async function verifyCase(conn, batchId, want) {
  const { batches } = await conn.request('GET', '/api/db-overview');
  const held = batches?.find((b) => b.batchId === batchId)?.overview;
  if (!held) throw new ConnectorError('case', 'mismatch', `the app has no batch ${batchId}`);
  for (const [theirs, ours] of [['Patients', 'patients'], ['Conditions', 'conditions'],
    ['Observations', 'observations'], ['Medications', 'medications']]) {
    compare('case', ours, held[theirs], want.totals[ours]);
  }
  return null;
}

// Both apps take a bundle the same way. The Case app also asks the sender to attest the data use; datasets here
// are synthetic only (R9).
const importFhir = (extra) => async (conn, batchId, bundle, importPassword) => {
  const headers = { 'x-import-password': importPassword };
  await conn.request('POST', '/api/init-schema', { headers, body: {} });
  return (await conn.request('POST', '/api/import-fhir', { headers, body: { batchId, bundle, ...extra } })).imported;
};

const APPS = {
  case: { send: importFhir({ attested: true }), verify: verifyCase },
  cohort: {
    send: importFhir(),
    verify: verifyCohort,
  },
};

const appFor = (app) => {
  if (!Object.hasOwn(APPS, app)) throw new ConnectorError(app, 'config', 'loading is not supported');
  return APPS[app];
};

async function loadDataset(pool, conn, { datasetId, importPassword }) {
  const spec = appFor(conn.app);
  if (!importPassword) throw new ConnectorError(conn.app, 'config', 'the import password is required');
  const snapshot = await adapter.snapshot(pool, datasetId);
  const resources = await adapter.resources(pool, datasetId);
  const want = expected(resources);
  const batch = batchFor(snapshot);
  const bundle = { resourceType: 'Bundle', type: 'collection', entry: resources.map((resource) => ({ resource })) };
  const imported = await spec.send(conn, batch, bundle, importPassword);
  for (const [what, n] of Object.entries(want.totals)) compare(conn.app, `imported ${what}`, imported?.[what], n);
  await spec.verify(conn, batch, want);
  const r = await pool.query(
    `INSERT INTO dataset_load (dataset_id, app, batch, snapshot_hash, counts) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (dataset_id, app) DO UPDATE SET batch = $3, snapshot_hash = $4, counts = $5, loaded_at = now()
     RETURNING *`, [datasetId, conn.app, batch, snapshot, JSON.stringify(want.totals)]);
  return r.rows[0];
}

// Run again before using an app: what it holds may have changed since the load.
async function verifyLoad(pool, conn, datasetId) {
  const load = (await pool.query('SELECT * FROM dataset_load WHERE dataset_id = $1 AND app = $2', [datasetId, conn.app])).rows[0];
  if (!load) throw new ConnectorError(conn.app, 'not_loaded', 'the dataset has not been loaded into this app');
  if (await adapter.snapshot(pool, datasetId) !== load.snapshot_hash) {
    throw new ConnectorError(conn.app, 'mismatch', 'the dataset has changed since it was loaded');
  }
  const cohortId = await appFor(conn.app).verify(conn, load.batch, expected(await adapter.resources(pool, datasetId)));
  return { ...load, ...(cohortId && { cohortId }) };
}

module.exports = { loadDataset, verifyLoad, batchFor, expected };
