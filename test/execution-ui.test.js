const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { approvedStudy } = require('./helpers/cohortdef');

test('run the approved protocol, replay it, and see its steps and log', async (t) => {
  const { pool, study, data } = await approvedStudy(t);
  const { signIn } = await serve(t, { pool });
  const user = await signIn('researcher');
  const reviewer = await signIn('reviewer');
  assert.strictEqual((await reviewer(`/studies/${study.id}/runs`, { datasetId: data.id })).status, 403);
  const ran = (await user(`/studies/${study.id}/runs`, { datasetId: data.id })).body;
  assert.strictEqual(ran.status, 'succeeded');
  const [run] = (await reviewer(`/studies/${study.id}/runs`)).body;
  assert.strictEqual(run.dataset, data.name);
  assert.strictEqual((await user(`/runs/${run.id}/replay`, {})).body.match, true);
  assert.strictEqual((await user(`/runs/${run.id}/cancel`, {})).status, 400);
  assert.strictEqual((await user('/runs/999/resume', {})).status, 404);

  const { load, html } = await loadWeb(t);
  const { Run } = await load('screens/Execution.jsx');
  const page = html(Run, { run, canWrite: true, onAction() {} });
  assert.match(page, /succeeded/);
  assert.match(page, /logrank|log-rank|log_rank/);
  assert.match(page, /Replay and compare/);
  const paused = { ...run, status: 'paused', deviations: [{ id: 1, version: 3, reason: 'changed', approved: false }] };
  assert.match(html(Run, { run: paused, canWrite: true }), /Deviations from protocol.*not approved.*Carry on/);
});
