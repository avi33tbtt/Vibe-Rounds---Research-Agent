const test = require('node:test');
const assert = require('node:assert');
const C = require('../packages/core/context/search');
const { seedDemoElements } = require('../packages/core/context/terminology');
const { registerContext } = require('../packages/core/context/temporal');
const { registerItems } = require('../packages/core/context/forms');
const { importBundle } = require('../packages/core/context/adapter');
const { index } = require('../packages/core/capability/registry');
const { addHypothesis } = require('../packages/core/knowledge/knowledge');
const { studyFixture } = require('./helpers/study');
const { freshDb } = require('./helpers/db');
const manifest = require('../capabilities/logrank/manifest.json');

test('every layer answers the same two calls', async (t) => {
  const pool = await freshDb(t);
  await seedDemoElements(pool);
  await registerContext(pool, { contextId: 'baseline', kind: 'window', name: 'Baseline', source: 'demo',
    definition: { anchor: 't2dm@1', fromDay: 0, toDay: 1 } });
  await registerItems(pool, [{ itemId: 'demo', version: '1', kind: 'form', title: 'Demo', status: 'draft', path: 'x', sha256: 'a', body: {} }]);
  await importBundle(pool, 'tiny', { resourceType: 'Bundle', entry: [{ resource: { resourceType: 'Patient', id: 'p1' } }] });
  await index(pool, manifest);

  assert.deepStrictEqual(C.LAYERS, ['element', 'temporal', 'form', 'capability', 'data', 'knowledge']);
  for (const [layer, q] of [['element', 'diabetes'], ['temporal', 'baseline'], ['form', 'demo'], ['data', 'tiny']]) {
    const [first] = await C.search(pool, layer, q);
    assert.ok(await C.get(pool, first.ref), layer);
  }
  // A capability that was only discovered is not offered.
  assert.deepStrictEqual(await C.search(pool, 'capability', 'log'), []);
  await assert.rejects(C.get(pool, `capability/${manifest.capability_id}@${manifest.version}`), /no such item/);
  // Small counts are masked.
  const [data] = await C.search(pool, 'data', 'tiny');
  assert.strictEqual((await C.get(pool, data.ref)).types[0].patients, null);
  assert.deepStrictEqual(await C.search(pool, 'knowledge', 'x'), []);
  await assert.rejects(C.search(pool, 'nothing', 'x'), /unknown layer/);
  await assert.rejects(C.get(pool, 'element/t2dm'), /bad ref/);
});

test('study knowledge is searchable and fetched by reference', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  await addHypothesis(pool, { studyId: study.id, text: 'Higher pressure goes with faster decline', userId: researcher.id });
  const [h] = await C.search(pool, 'knowledge', 'faster decline');
  assert.strictEqual((await C.get(pool, h.ref)).status, 'proposed');
});
