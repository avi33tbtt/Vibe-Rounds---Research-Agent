const test = require('node:test');
const assert = require('node:assert');
const R = require('../packages/core/context/temporal');
const { seedDemoElements } = require('../packages/core/context/terminology');
const { freshDb } = require('./helpers/db');

test('windows, sequences and intervals are checked, versioned and searchable', async (t) => {
  const pool = await freshDb(t);
  await seedDemoElements(pool);
  const add = (contextId, kind, definition) => R.registerContext(pool, { contextId, kind, name: contextId, definition, source: 'demo' });
  await add('baseline', 'window', { anchor: 't2dm@1', fromDay: -90, toDay: 90 });
  await add('treated', 'sequence', { steps: ['t2dm@1', 'metformin@1'], maxGapDays: 365 });
  await add('to_ckd', 'interval', { start: 't2dm@1', end: 'ckd@1', minDays: 0 });
  assert.strictEqual((await R.getContext(pool, 'baseline')).definition.toDay, 90);
  assert.deepStrictEqual((await R.searchContexts(pool, 'sequence')).map((c) => c.contextId), ['treated']);
  assert.strictEqual((await add('baseline', 'window', { anchor: 't2dm@1', fromDay: 0, toDay: 30 })).version, 2);
  assert.strictEqual((await R.getContext(pool, 'baseline@1')).definition.toDay, 90);

  await assert.rejects(add('bad', 'window', { anchor: 't2dm@1', fromDay: 5, toDay: 1 }), /lower bound/);
  await assert.rejects(add('bad', 'window', { anchor: 'nothing@1', fromDay: 0, toDay: 1 }), /no such element/);
  await assert.rejects(add('bad', 'window', { anchor: 't2dm', fromDay: 0, toDay: 1 }), /wrong format/);
  await assert.rejects(add('bad', 'sequence', { steps: ['t2dm@1'], maxGapDays: 1 }), /too few/);
  await assert.rejects(add('bad', 'loop', {}), /unknown kind/);
  await assert.rejects(pool.query('DELETE FROM temporal_context'));
});
