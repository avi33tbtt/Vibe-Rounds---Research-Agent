const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { demoProtocol } = require('./helpers/study');

test('a reviewer approves the version shown; versions can be compared', async (t) => {
  const { signIn } = await serve(t);
  const user = await signIn('researcher');
  const reviewer = await signIn('reviewer');
  const project = (await user('/projects', { name: 'p' })).body;
  const study = (await user(`/projects/${project.id}/studies`, { title: 's' })).body;
  const path = `/studies/${study.id}`;
  const v1 = (await user(`${path}/versions`, { content: demoProtocol() })).body;
  const v2 = (await user(`${path}/versions`, { content: { ...demoProtocol(), population: 'other', rationale: 'new' },
    base: 1, reason: 'narrower' })).body;
  for (const to of ['knowledge', 'designed', 'feasibility', 'protocol-ready']) await user(`${path}/state`, { to });
  assert.strictEqual((await user(`/versions/${v2.id}/approve`, { hash: v2.hash })).status, 403);
  assert.match((await reviewer(`/versions/${v2.id}/approve`, { hash: v1.hash })).body.error, /hash/);
  assert.strictEqual((await reviewer(`/versions/${v2.id}/approve`, { hash: v2.hash })).status, 200);
  const read = (await user(path)).body;
  assert.strictEqual(read.state, 'approved');
  assert.strictEqual(read.versions[0].approvedBy, 'ui-reviewer');
  const changes = (await user(`${path}/compare?from=1&to=2`)).body;
  assert.deepStrictEqual(changes.map((c) => [c.field, c.material]), [['population', true], ['rationale', false]]);
  assert.strictEqual((await user(`${path}/compare?from=1&to=9`)).status, 404);

  const { load, html } = await loadWeb(t);
  const { default: Versions, Changes } = await load('screens/Versions.jsx');
  assert.match(html(Changes, { changes }), /needs attention/);
  const waiting = { ...read, state: 'protocol-ready', versions: [{ ...read.versions[0], approvedBy: null }] };
  assert.match(html(Versions, { study: waiting, user: { role: 'reviewer' } }), /Approve version 2/);
  assert.doesNotMatch(html(Versions, { study: waiting, user: { role: 'researcher' } }), /Approve version/);
});
