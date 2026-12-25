const test = require('node:test');
const assert = require('node:assert');
const { syncContent } = require('../connectors/marketplace/content');
const { currentItems } = require('../packages/core/context/content');
const { freshDb } = require('./helpers/db');
const { market } = require('./helpers/market');

const files = {
  'fhir/a.json': ['template', { key: 'ckd', title: 'CKD', status: 'starter', steps: [] }],
  'fhir/b.json': ['wizard', { id: 'w' }],
  'fhir/c.json': ['analytic', { format: 'something-else/9', id: 'x' }],
  'emr/forms/f.json': ['emr-form', { format: 'vcei-form/1', id: 'f', version: '1.0.0', status: 'active', sections: [] }],
};

test('indexes every item; unknown role or format is listed with a reason', async (t) => {
  const pool = await freshDb(t);
  const m = market(t, files);
  assert.deepStrictEqual(await syncContent(pool, m.dir), { added: 4, total: 4, unusable: 2 });
  const items = await currentItems(pool);
  assert.deepStrictEqual(items.map((i) => [i.path, i.usable, i.draft]), [
    ['emr/forms/f.json', true, false], ['fhir/a.json', true, true], ['fhir/b.json', false, true], ['fhir/c.json', false, true]]);
  assert.strictEqual(items[2].reason, 'unknown role: wizard');
  assert.match(items[3].reason, /unknown format/);
  assert.strictEqual(items[1].version, items[1].sha256.slice(0, 12));
  assert.strictEqual((await syncContent(pool, m.dir)).added, 0);

  m.write('fhir/a.json', '{}');
  await assert.rejects(syncContent(pool, m.dir), /checksum/);
});

test('a removed item leaves the current index; a changed one needs a new version', async (t) => {
  const pool = await freshDb(t);
  await syncContent(pool, market(t, files).dir);
  await syncContent(pool, market(t, { 'fhir/a.json': files['fhir/a.json'] }).dir);
  assert.strictEqual((await currentItems(pool)).length, 1);
  const form = { ...files['emr/forms/f.json'][1], title: 'other' };
  await assert.rejects(syncContent(pool, market(t, { 'emr/forms/f.json': ['emr-form', form] }).dir), /without a new version/);
});
