const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { approvedStudy } = require('./helpers/cohortdef');

test('results of a real run are labelled, carry provenance and keep masked cells hidden', async (t) => {
  const { pool, study, data, content } = await approvedStudy(t);
  const { signIn } = await serve(t, { pool });
  const user = await signIn('researcher');
  await user(`/studies/${study.id}/runs`, { datasetId: data.id });
  const [run] = (await user(`/studies/${study.id}/runs`)).body;

  const { load, html } = await loadWeb(t);
  const { Report, Value, findings } = await load('screens/Results.jsx');
  const all = findings(run);
  assert.deepStrictEqual(all.map((f) => f.section), ['describe', 'analysis', 'descriptive', 'comparative', 'longitudinal', 'missingness']);
  for (const f of all) assert.strictEqual(f.provenance.dataSnapshot, run.snapshot);
  assert.match(all[1].provenance.checksum, /^[0-9a-f]{64}$/);
  const page = html(Report, { run, content });
  assert.strictEqual(page.match(/dataset finding/g).length, all.length);
  assert.strictEqual(page.match(/<summary>Provenance/g).length, all.length);
  assert.match(page, /synthetic data/);
  assert.ok(!page.includes('syn-'));
  assert.match(html(Value, { value: { events: null }, source: 'x' }), /not shown/);
});
