const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { freshDb } = require('./helpers/db');
const { syntheticData } = require('./helpers/cohortdef');

test('datasets, patient search and the patient view reach the screens', async (t) => {
  const pool = await freshDb(t);
  const data = await syntheticData(pool, 20);
  const { base, signIn } = await serve(t, { pool });
  const user = await signIn('reviewer');
  assert.strictEqual((await user('/datasets')).body[0].patients, 20);
  assert.strictEqual((await user(`/datasets/${data.id}/context`)).status, 200);
  const [id] = (await user(`/datasets/${data.id}/patients?q=-7`)).body;
  const view = (await user(`/datasets/${data.id}/patients/${id}`)).body;
  assert.strictEqual(view.patientLevel, true);
  assert.strictEqual((await user(`/datasets/${data.id}/patients/nobody`)).status, 400);
  assert.strictEqual((await user('/datasets/999/context')).status, 404);
  assert.strictEqual((await fetch(`${base}/api/datasets/${data.id}/patients/${id}`)).status, 401);

  const { load, html } = await loadWeb(t);
  const { PatientView } = await load('screens/Patient.jsx');
  const page = html(PatientView, { view });
  assert.match(page, /patient-level/);
  assert.match(page, /Timeline/);
  const { ContextList } = await load('screens/Context.jsx');
  const items = [{ list: 'fhir', sha256: 'a', itemId: 'form-x', role: 'form', version: '1', status: 'blocked',
    draft: true, gaps: [{ field: 'f', reason: 'not recorded in the dataset' }] }];
  assert.match(html(ContextList, { items }), /blocked.*draft.*not recorded/);
});
