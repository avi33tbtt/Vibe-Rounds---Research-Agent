const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');

test('projects and studies: researcher adds, reviewer only reads, anonymous is refused', async (t) => {
  const { base, signIn } = await serve(t);
  const researcher = await signIn('researcher');
  const reviewer = await signIn('reviewer');
  const project = (await researcher('/projects', { name: ' demo ' })).body;
  assert.strictEqual(project.name, 'demo');
  await researcher(`/projects/${project.id}/studies`, { title: 'first' });
  const list = (await reviewer('/projects')).body;
  assert.deepStrictEqual(list[0].studies.map((s) => [s.title, s.state]), [['first', 'draft']]);
  assert.strictEqual((await reviewer('/projects', { name: 'x' })).status, 403);
  assert.strictEqual((await researcher('/projects', { name: '  ' })).status, 400);
  assert.strictEqual((await researcher('/projects/999/studies', { title: 'x' })).status, 404);
  assert.strictEqual((await fetch(`${base}/api/projects`)).status, 401);
});

test('the shell shows navigation and the study list', async (t) => {
  const { load, html } = await loadWeb(t);
  const { Shell } = await load('App.jsx');
  const { ProjectList } = await load('screens/Studies.jsx');
  const { parseRoute } = await load('route.js');
  assert.deepStrictEqual(parseRoute('#/study/3/plan'), { page: 'study', args: ['3', 'plan'] });
  const shell = html(Shell, { user: { username: 'r', role: 'researcher' }, route: parseRoute(''), onSignOut() {} });
  assert.match(shell, /Studies/);
  assert.match(shell, /Synthetic data only/);
  const projects = [{ id: 1, name: 'demo', studies: [{ id: 2, title: 'first', state: 'draft' }] }];
  assert.match(html(ProjectList, { projects, canWrite: false }), /href="#\/study\/2"/);
  assert.doesNotMatch(html(ProjectList, { projects, canWrite: false }), /New study/);
});
