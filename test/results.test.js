const test = require('node:test');
const assert = require('node:assert');
const { result, comparative, close } = require('../packages/core/execution/results');
const { freshDb } = require('./helpers/db');
const { definition, syntheticData } = require('./helpers/cohortdef');

test('results by group, with the planted direction visible and sensitivity runs as declared', async (t) => {
  const pool = await freshDb(t);
  const data = await syntheticData(pool, 600);
  const cohort = { ...definition(), outcome: { element: 'egfr@1', kind: 'decline', percent: 25 } };
  const content = { cohort, sensitivity: [{ name: 'larger decline', percent: 30 }] };
  const get = (kind) => result(pool, data.id, content, kind);
  const c = await get('comparative');
  // The synthetic set plants a faster decline in the exposed group.
  assert.ok(c.exposed.proportion > c.unexposed.proportion);
  assert.ok((await get('longitudinal')).length > 2);
  assert.ok((await get('descriptive')).exposed.medianAge > 0);
  assert.ok('exposureUnknown' in await get('missingness'));
  const [s] = await get('sensitivity');
  assert.strictEqual(s.name, 'larger decline');
  assert.ok(!JSON.stringify([c, s]).includes('syn-'));
});

test('a small cell hides both groups', () => {
  const rows = (n, exposed, events) => Array.from({ length: n }, (_, i) => ({ exposed,
    outcome: { atRisk: true, measurable: true, event: i < events ? '2021-01-01' : null } }));
  const out = comparative([...rows(20, true, 2), ...rows(20, false, 10)]);
  assert.deepStrictEqual([out.exposed.events, out.unexposed.events, out.unexposed.proportion], [null, null, null]);
  assert.deepStrictEqual([close(['a', 'b'], ['a']), close(['a'], ['a'])], [true, false]);
});
