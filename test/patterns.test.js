const test = require('node:test');
const assert = require('node:assert');
const { connect } = require('../connectors/base');
const { elements, relationships, frequentChains } = require('../connectors/patterns');
const { loadDataset, verifyLoad, batchFor } = require('../connectors/load');
const { importBundle } = require('../packages/core/context/adapter');
const { generate } = require('../packages/core/context/synthetic');
const { freshDb } = require('./helpers/db');
const { fakeApp } = require('./helpers/app');

const element = (code, patients, records) => ({ system: 's', code, meaning: code, patients, records, dataPoints: records });

test('returns elements, relationships and chains with small groups masked', async (t) => {
  const results = { 1: { pairs: [{ followedBy: '<5' }] }, 2: { chains: [{ steps: [], patients: 2 }], limits: ['x'] } };
  const app = await fakeApp(t, {
    'GET /api/batches': () => [200, { batches: [{ id: '7', name: 'b1' }] }],
    'GET /api/batches/7/elements': () => [200, { elements: [element('a', 40, 50), element('b', 2, 3)] }],
    'POST /api/batches/7/population/treatment-pairs': () => [202, { job: '1' }],
    'POST /api/pattern-discover': () => [202, { job: '2' }],
    'GET /api/jobs/1': () => [200, { state: 'done', result: results[1] }],
    'GET /api/jobs/2': () => [200, { state: 'done', result: results[2] }],
  });
  const c = connect('patterns', app.options);
  const [, rare] = (await elements(c, 'b1')).elements;
  assert.deepStrictEqual([rare.patients, rare.records], ['<5', null]);
  assert.deepStrictEqual((await relationships(c, 'b1')).pairs, results[1].pairs);
  assert.strictEqual((await frequentChains(c, 'b1')).chains[0].patients, '<5');
  await assert.rejects(elements(c, 'other'), { code: 'no_batch' });
});

test('loads once into Patterns and verifies records and condition counts', async (t) => {
  const pool = await freshDb(t);
  const d = await importBundle(pool, 'syn', generate({ patients: 30 }));
  const batches = [];
  let uploads = 0;
  let totals;
  let held;
  const app = await fakeApp(t, {
    'GET /api/batches': () => [200, { batches }],
    'POST /api/batches': ({ batchName, dataKind, bundle }) => {
      assert.strictEqual(dataKind, 'synthetic');
      uploads += 1;
      batches.push({ id: '1', name: batchName });
      const all = bundle.entry.map((e) => e.resource).filter((r) => r.resourceType !== 'Patient');
      totals = { patients: 30, records: all.length };
      const codes = new Map();
      for (const r of all.filter((x) => x.resourceType === 'Condition')) {
        codes.set(r.code.coding[0].code, [...(codes.get(r.code.coding[0].code) || []), r.subject.reference]);
      }
      held = [...codes].map(([code, who]) => element(code, new Set(who).size, who.length));
      return [202, { batch: '1', job: '1' }];
    },
    'GET /api/jobs/1': () => [200, { state: 'done', result: {} }],
    'GET /api/batches/1/elements': () => [200, { totals, elements: held }],
  });
  const c = connect('patterns', app.options);
  const load = await loadDataset(pool, c, { datasetId: d.id });
  assert.strictEqual(load.batch, batchFor(d.snapshot_hash));
  await loadDataset(pool, c, { datasetId: d.id });
  assert.strictEqual(uploads, 1);
  totals.records += 1;
  await assert.rejects(verifyLoad(pool, c, d.id), { code: 'mismatch', message: /records/ });
});
