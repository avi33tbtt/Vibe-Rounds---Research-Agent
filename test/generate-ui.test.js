const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { generate } = require('../packages/core/context/synthetic');

test('generate a named batch with patients, years and seed', async (t) => {
  const { signIn } = await serve(t);
  const user = await signIn('researcher');
  const reviewer = await signIn('reviewer');
  const body = { name: 'g', patients: 30, years: 2, seed: 5 };
  assert.strictEqual((await reviewer('/datasets/synthetic', body)).status, 403);
  const made = (await user('/datasets/synthetic', body)).body;
  const again = (await user('/datasets/synthetic', { ...body, name: 'g2' })).body;
  assert.strictEqual(made.snapshot_hash, again.snapshot_hash);
  assert.strictEqual((await user('/datasets')).body[0].patients, 30);
  for (const bad of [{ patients: 0 }, { years: 11 }, { seed: 1.5 }, { name: ' ' }]) {
    assert.strictEqual((await user('/datasets/synthetic', { ...body, name: 'x', ...bad })).status, 400);
  }
  const dates = generate({ patients: 1, years: 2 }).entry.map((e) => e.resource)
    .filter((r) => r.resourceType === 'Observation').map((r) => r.effectiveDateTime).sort();
  assert.ok((Date.parse(dates.at(-1)) - Date.parse(dates[0])) / 86400000 <= 728);
  assert.deepStrictEqual(generate({ patients: 5 }), generate({ patients: 5, years: undefined }));

  const { load, html } = await loadWeb(t);
  const { default: Generate } = await load('screens/Generate.jsx');
  assert.match(html(Generate, {}), /Years of follow-up/);
});
