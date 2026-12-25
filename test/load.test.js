const test = require('node:test');
const assert = require('node:assert');
const { connect } = require('../connectors/base');
const { loadDataset, verifyLoad } = require('../connectors/load');
const { importBundle } = require('../packages/core/context/adapter');
const { generate } = require('../packages/core/context/synthetic');
const { freshDb } = require('./helpers/db');
const { fakeApp } = require('./helpers/app');
const { fakeCohort } = require('./helpers/cohort');

test('loads a dataset, records its hash, and stops on any difference', async (t) => {
  const pool = await freshDb(t);
  const d = await importBundle(pool, 'syn', generate({ patients: 30 }));
  const state = fakeCohort();
  const conn = connect('cohort', (await fakeApp(t, state.routes)).options);
  await assert.rejects(verifyLoad(pool, conn, d.id), { code: 'not_loaded' });
  await assert.rejects(loadDataset(pool, conn, { datasetId: d.id, importPassword: 'wrong' }), { code: 'http' });

  const load = await loadDataset(pool, conn, { datasetId: d.id, importPassword: 'import-password' });
  assert.strictEqual(load.snapshot_hash, d.snapshot_hash);
  assert.strictEqual(load.counts.patients, 30);
  assert.ok((await verifyLoad(pool, conn, d.id)).cohortId);

  state.batches.get(load.batch).set('Patient/extra', { resourceType: 'Patient', id: 'extra' });
  await assert.rejects(verifyLoad(pool, conn, d.id), { code: 'mismatch', message: /patients: the app has 31/ });
});
