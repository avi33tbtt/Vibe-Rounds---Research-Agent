const test = require('node:test');
const assert = require('node:assert');
const { syncContent } = require('../connectors/marketplace/content');
const { readNeeds, variables } = require('../packages/core/context/needs');
const { seedDemoElements } = require('../packages/core/context/terminology');
const { freshDb } = require('./helpers/db');
const { market } = require('./helpers/market');

const LOINC = 'http://loinc.org';
const files = {
  'emr/forms/f.json': ['emr-form', { format: 'vcei-form/1', id: 'f', version: '1', sections: [{ id: 's', fields: [
    { id: 'hba1c', code: { system: LOINC, code: '4548-4' }, unit: '%' }, { id: 'note' }] }] }],
  'fhir/m.json': ['disease-module', { schema: 'vibe-rounds-disease-module/2', key: 'dm2-htn', includes: ['dm2'],
    analytics: ['overview'], labs: [{ name: 'egfr', loinc: '33914-3', unit: 'x' }],
    condition: { codes: [{ system: 'SNOMED', code: '44054006' }] }, generator: { condition: { snomed: '999' } } }],
  'fhir/c.json': ['capability', { format: 'vrr-capability/1', capability_id: 'abc' }],
  'fhir/u.json': ['wizard', {}],
};

test('every item yields needs or a reason; a form with no analytic still yields variables', async (t) => {
  const pool = await freshDb(t);
  await seedDemoElements(pool);
  await syncContent(pool, market(t, files).dir);
  assert.deepStrictEqual(await readNeeds(pool), { read: 4, total: 4 });
  assert.deepStrictEqual(await readNeeds(pool), { read: 0, total: 4 });
  const rows = (await pool.query(`SELECT c.path, n.analytics, n.modules, n.reason FROM content_needs n
    JOIN content_item c ON c.id = n.item_pk ORDER BY c.path`)).rows;
  assert.deepStrictEqual(rows.map((r) => !!r.reason), [false, true, false, true]);
  assert.deepStrictEqual(rows[2].analytics, [{ app: 'cohort', id: 'dm2_htn_overview' }]);
  assert.deepStrictEqual(rows[2].modules, ['dm2']);

  const v = await variables(pool);
  assert.deepStrictEqual(v.map((x) => x.code), ['33914-3', '4548-4', '44054006']);
  assert.deepStrictEqual([v[1].unit, v[1].items, v[1].elements], ['%', ['f'], ['hba1c@1']]);
  const uncoded = await pool.query('SELECT field, reason FROM content_variable WHERE reason IS NOT NULL');
  assert.deepStrictEqual(uncoded.rows, [{ field: 'note', reason: 'no code' }]);
});
