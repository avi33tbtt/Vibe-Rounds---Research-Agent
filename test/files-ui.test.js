const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { demoProtocol } = require('./helpers/study');

test('a saved study reopens as a draft with its versions; results download with provenance', async (t) => {
  const { signIn } = await serve(t);
  const user = await signIn('researcher');
  const reviewer = await signIn('reviewer');
  const project = (await user('/projects', { name: 'p' })).body;
  const study = (await user(`/projects/${project.id}/studies`, { title: 's' })).body;
  await user(`/studies/${study.id}/versions`, { content: demoProtocol() });
  await user(`/studies/${study.id}/versions`, { content: demoProtocol(), base: 1, reason: 'again' });
  const file = (await reviewer(`/studies/${study.id}/file`)).body;
  assert.strictEqual(file.versions.length, 2);
  assert.strictEqual((await reviewer(`/projects/${project.id}/open`, { file })).status, 403);
  const opened = (await user(`/projects/${project.id}/open`, { file })).body;
  const read = (await user(`/studies/${opened.id}`)).body;
  assert.strictEqual(read.state, 'draft');
  assert.deepStrictEqual(read.versions.map((v) => [v.version, v.approvedBy]), [[2, null], [1, null]]);
  const broken = { ...file, versions: [file.versions[0], { content: {}, reason: 'x' }] };
  assert.match((await user(`/projects/${project.id}/open`, { file: broken })).body.error, /version 2/);
  assert.strictEqual((await user('/projects')).body[0].studies.length, 2);

  const { load } = await loadWeb(t);
  const { resultsFile } = await load('screens/Results.jsx');
  const run = { id: 1, version: 1, planHash: 'h', snapshot: 's', plan: [{ id: 'describe', kind: 'describe' }],
    log: [{ name: 'describe', status: 'succeeded', detail: { patients: 9 }, at: 'now' }] };
  const out = resultsFile(run, { limitations: ['l'] });
  assert.strictEqual(out.findings[0].label, 'dataset finding');
  assert.strictEqual(out.findings[0].provenance.dataSnapshot, 's');
});
