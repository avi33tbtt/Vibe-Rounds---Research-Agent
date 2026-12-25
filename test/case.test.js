const test = require('node:test');
const assert = require('node:assert');
const { connect } = require('../connectors/base');
const { runCaseAnalytic } = require('../connectors/case');
const { loadDataset, verifyLoad } = require('../connectors/load');
const { importBundle } = require('../packages/core/context/adapter');
const { generate } = require('../packages/core/context/synthetic');
const { freshDb } = require('./helpers/db');
const { fakeApp } = require('./helpers/app');

const ask = { analytic: 'lab-trends', batchId: 'b1', patientId: 'p1' };

test('runs one patient, marks it patient-level and checks whose answer it is', async (t) => {
  let answered = 'p1';
  const app = await fakeApp(t, {
    'POST /api/case-analytics/run': () => [200, { result: {
      mode: 'v2', scope: { cases: [answered], asOf: null }, sections: [{ id: 'tests', cols: ['Case'], rows: [[answered]] }],
    } }],
  });
  const c = connect('case', app.options);
  const r = await runCaseAnalytic(c, ask);
  assert.strictEqual(r.patientLevel, true);
  assert.deepStrictEqual(app.calls[0].body.cases, ['batch:b1/p1']);
  answered = 'p2';
  await assert.rejects(runCaseAnalytic(c, ask), { code: 'scope' });
  await assert.rejects(runCaseAnalytic(c, { ...ask, patientId: 'a/b' }), { code: 'config' });
});

test('loads the dataset into the Case app and verifies its counts', async (t) => {
  const pool = await freshDb(t);
  const d = await importBundle(pool, 'syn', generate({ patients: 8 }));
  let held;
  const app = await fakeApp(t, {
    'POST /api/init-schema': () => [200, {}],
    'POST /api/import-fhir': ({ batchId, bundle, attested }) => {
      assert.strictEqual(attested, true);
      const n = (type) => bundle.entry.filter((e) => e.resource.resourceType === type).length;
      held = { batchId, overview: { Patients: n('Patient'), Conditions: n('Condition'), Observations: n('Observation'), Medications: n('MedicationRequest') } };
      return [200, { imported: { patients: n('Patient'), conditions: n('Condition'), observations: n('Observation'), medications: n('MedicationRequest'), skipped: 0 } }];
    },
    'GET /api/db-overview': () => [200, { batches: held ? [held] : [] }],
  });
  const c = connect('case', app.options);
  await loadDataset(pool, c, { datasetId: d.id, importPassword: 'x' });
  await verifyLoad(pool, c, d.id);
  held.overview.Observations -= 1;
  await assert.rejects(verifyLoad(pool, c, d.id), { code: 'mismatch', message: /observations/ });
});
