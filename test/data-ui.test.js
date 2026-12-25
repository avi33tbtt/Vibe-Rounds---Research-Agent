const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { generate } = require('../packages/core/context/synthetic');

test('upload a bundle or NDJSON, list, delete; only synthetic data from allowed users', async (t) => {
  const { base, signIn } = await serve(t);
  const user = await signIn('researcher');
  const reviewer = await signIn('reviewer');
  const bundle = generate({ patients: 100 });
  const text = JSON.stringify(bundle);
  assert.ok(text.length > 100 * 1024, 'larger than the ordinary request limit');
  assert.match((await user('/datasets', { name: 'a', text })).body.error, /synthetic/);
  assert.strictEqual((await reviewer('/datasets', { name: 'a', text, synthetic: true })).status, 403);
  const a = await user('/datasets', { name: 'a', text, synthetic: true });
  assert.strictEqual(a.status, 200);
  const ndjson = generate({ patients: 2, seed: 7 }).entry.map((e) => JSON.stringify(e.resource)).join('\n');
  assert.strictEqual((await user('/datasets', { name: 'b', text: ndjson, synthetic: true })).status, 200);
  assert.strictEqual((await user('/datasets', { name: 'b', text: ndjson, synthetic: true })).status, 409);
  assert.match((await user('/datasets', { name: 'c', text: '{}\nnope', synthetic: true })).body.error, /line 2/);
  assert.deepStrictEqual((await user('/datasets')).body.map((d) => [d.name, d.patients]), [['b', 2], ['a', 100]]);
  assert.strictEqual((await reviewer(`/datasets/${a.body.id}`, undefined, 'DELETE')).status, 403);
  assert.strictEqual((await user(`/datasets/${a.body.id}`, undefined, 'DELETE')).status, 200);
  assert.strictEqual((await user(`/datasets/${a.body.id}`, undefined, 'DELETE')).status, 404);
  const anonymous = await fetch(`${base}/api/datasets`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text });
  assert.strictEqual(anonymous.status, 401);

  const { load, html } = await loadWeb(t);
  const { Batches } = await load('screens/Data.jsx');
  const list = [{ id: 1, name: 'b', patients: 2, importedAt: '2026-12-25T00:00:00Z', snapshot: 'a'.repeat(64) }];
  assert.match(html(Batches, { list, canWrite: true }), /Delete…/);
  assert.doesNotMatch(html(Batches, { list, canWrite: false }), /Delete/);
});
