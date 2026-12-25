const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { freshDb } = require('./helpers/db');
const { syntheticData } = require('./helpers/cohortdef');

test('coverage and quality checks of a batch', async (t) => {
  const pool = await freshDb(t);
  const data = await syntheticData(pool, 30);
  const { signIn } = await serve(t, { pool });
  const user = await signIn('reviewer');
  const report = (await user(`/datasets/${data.id}/quality`)).body;
  assert.strictEqual(report.patients, 30);
  assert.match(report.asOf, /^\d{4}-\d{2}-\d{2}$/);
  assert.strictEqual((await user(`/datasets/${data.id}/quality?asOf=2020-01-01`)).body.asOf, '2020-01-01');
  assert.strictEqual((await user(`/datasets/${data.id}/quality?asOf=soon`)).status, 400);

  const { load, html } = await loadWeb(t);
  const { Report } = await load('screens/Readiness.jsx');
  const page = html(Report, { report: { ...report, issues: { uncoded: 3, undated: 0 } } });
  assert.match(page, /uncoded: &lt;5/);
  assert.match(page, /Coverage/);
});
