const test = require('node:test');
const assert = require('node:assert');
const { setTimeout: wait } = require('node:timers/promises');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { approvedStudy } = require('./helpers/cohortdef');
const { stubModel, stubAsk, SECRET } = require('./helpers/model');
const { finish } = require('./helpers/candidate');
const { addVersion } = require('../packages/core/study/protocol');

test('auto mode cannot pass an edited protocol, and shows that it waits', async (t) => {
  const { pool, study, data, version, researcher } = await approvedStudy(t);
  await stubModel(pool);
  // The protocol is edited while the plan runs; auto mode must then stop for approval (R5).
  const stub = stubAsk([{ action: 'tool', tool: 'run_plan', arguments: {} }, finish({ note: 'finished' })]);
  const ask = async (settings, message) => {
    if (stub.sent.length === 1) {
      await addVersion(pool, { studyId: study.id, content: { ...version.content, question: 'Another question' }, reason: 'edited', userId: researcher.id });
    }
    return stub.ask(settings, message);
  };
  const { signIn } = await serve(t, { pool, ask, secret: SECRET });
  const user = await signIn('researcher');
  const reviewer = await signIn('reviewer');
  const path = `/studies/${study.id}/auto`;
  const start = { action: 'start', datasetId: data.id };
  assert.strictEqual((await user(path, start)).status, 409);
  assert.strictEqual((await user(`/studies/${study.id}/mode`, { mode: 'auto' })).body.mode, 'auto');
  assert.strictEqual((await reviewer(path, start)).status, 403);
  assert.strictEqual((await user(path, start)).status, 200);
  let state;
  for (let i = 0; i < 200; i += 1) {
    state = (await reviewer(path)).body;
    if (!state.running) break;
    await wait(50);
  }
  assert.strictEqual(state.events[0].kind, 'waiting');
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM approval')).rows[0].n, 1);
  assert.strictEqual((await user(path, { action: 'approve' })).status, 400);
  assert.strictEqual((await user(`/studies/${study.id}/mode`, { mode: 'human' })).body.mode, 'human');

  const { load, html } = await loadWeb(t);
  const { AutoView } = await load('screens/Auto.jsx');
  const page = html(AutoView, { state, study, canWrite: false, onAction() {} });
  assert.match(page, /Waiting: for approval/);
  assert.match(page, /approve the latest version/);
  assert.match(html(AutoView, { state: { ...state, running: true }, study, canWrite: true, onAction() {} }), /Pause.*Stop.*Take over/);
});
