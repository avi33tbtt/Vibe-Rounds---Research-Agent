const test = require('node:test');
const assert = require('node:assert');
const T = require('../packages/core/context/terminology');
const { CODES, SYSTEMS } = require('../packages/core/context/synthetic');
const { freshDb } = require('./helpers/db');

test('elements are versioned, searchable and resolved through mappings', async (t) => {
  const pool = await freshDb(t);
  await T.seedDemoElements(pool);
  await T.seedDemoElements(pool);
  const egfr = await T.getElement(pool, 'egfr');
  assert.deepStrictEqual([egfr.version, egfr.codes[0].code], [1, CODES.egfr[1]]);
  assert.match(egfr.source, /demo/);
  assert.deepStrictEqual((await T.searchElements(pool, 'egfr')).map((e) => e.elementId), ['egfr']);
  await assert.rejects(pool.query("UPDATE element SET name = 'x'"));

  const local = { system: 'urn:test:local', code: 'GFR' };
  assert.deepStrictEqual(await T.resolveCode(pool, local), []);
  await T.addMapping(pool, { from: local, to: { system: SYSTEMS.loinc, code: CODES.egfr[1] }, source: 'test only' });
  assert.deepStrictEqual(await T.resolveCode(pool, local), [{ elementId: 'egfr', version: 1, mapped: true }]);

  await T.registerElement(pool, { elementId: 'egfr', name: 'eGFR', resourceType: 'Observation', source: 'test only',
    codes: [{ system: SYSTEMS.loinc, code: CODES.egfr[1] }] });
  assert.strictEqual((await T.getElement(pool, 'egfr')).version, 2);
  assert.strictEqual((await T.getElement(pool, 'egfr@1')).name, CODES.egfr[2]);
  await assert.rejects(T.registerElement(pool, { elementId: 'x_y', name: 'x', resourceType: 'Condition', source: ' ',
    codes: [{ system: 's', code: 'c' }] }));
  await assert.rejects(T.getElement(pool, 'nothing'), /no such element/);
});
