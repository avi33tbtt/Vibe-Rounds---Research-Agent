const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { stubModel, stubAsk, SECRET } = require('./helpers/model');
const { studyFor } = require('./helpers/api-study');
const { demoProtocol } = require('./helpers/study');
const { partsOf } = require('../packages/core/agents/advisor');

test('ask, edit, accept or reject a suggestion; only an accept changes the protocol', async (t) => {
  const replies = [];
  const stub = stubAsk(replies);
  const { pool, signIn } = await serve(t, { ask: stub.ask, secret: SECRET });
  await stubModel(pool);
  const user = await signIn('researcher');
  const { studyId } = await studyFor(pool, user);
  const finish = (suggestions) => ({ action: 'finish', output: { suggestions } });
  replies.push(finish(partsOf(demoProtocol())), finish([{ part: 'question', value: 'Sharper?' }]), finish([{ part: 'question', value: 'Other?' }]));
  const ask = () => user(`/studies/${studyId}/suggestions`, { request: 'draft it' });
  const versions = async () => (await user(`/studies/${studyId}`)).body.versions;

  const first = (await ask()).body;
  assert.strictEqual((await versions()).length, 0);
  const values = Object.fromEntries(partsOf(demoProtocol()).map((p) => [p.part, p.value]));
  assert.strictEqual((await user(`/suggestions/${first.id}`, { accept: true, values })).body.outcome, 'accepted');
  assert.strictEqual((await user(`/suggestions/${first.id}`, { accept: false })).status, 409);
  const second = (await ask()).body;
  assert.strictEqual((await user(`/suggestions/${second.id}`, { accept: true, values: { question: 'Mine?' } })).body.outcome, 'edited');
  assert.strictEqual((await versions())[0].content.question, 'Mine?');
  const third = (await ask()).body;
  assert.strictEqual((await user(`/suggestions/${third.id}`, { accept: false })).body.outcome, 'rejected');
  assert.strictEqual((await versions()).length, 2);
  assert.strictEqual((await user(`/studies/${studyId}/mode`, { mode: 'robot' })).status, 400);

  const { load, html } = await loadWeb(t);
  const { Suggestion } = await load('screens/Suggest.jsx');
  assert.match(html(Suggestion, { s: { fields: [{ part: 'question', value: 'Q?' }], requestedBy: 'r' } }), /Accept as a new version/);
});
