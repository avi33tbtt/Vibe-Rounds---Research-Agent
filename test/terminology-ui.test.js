const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { freshDb } = require('./helpers/db');
const { importBundle } = require('../packages/core/context/adapter');
const { loadElements, events } = require('../packages/core/feasibility/cohort');

test('load a file, review uncoded text, and the cohort then matches it', async (t) => {
  const pool = await freshDb(t);
  const record = { resourceType: 'Condition', id: 'c1', subject: { reference: 'Patient/p1' },
    code: { text: ' Sugar  Disease ' }, onsetDateTime: '2020-01-01' };
  const data = await importBundle(pool, 'u', { resourceType: 'Bundle',
    entry: [{ resource: { resourceType: 'Patient', id: 'p1' } }, { resource: record }] });
  const { signIn } = await serve(t, { pool });
  const user = await signIn('researcher');
  const file = { source: 'demo file', elements: [{ elementId: 'dm', name: 'Demo DM', resourceType: 'Condition',
    codes: [{ system: 'urn:demo', code: '1' }] }], mappings: [{ from: { system: 'urn:a', code: 'x' }, to: { system: 'urn:demo', code: '1' } }] };
  assert.deepStrictEqual((await user('/terminology', { file })).body, { elements: 1, mappings: 1 });
  assert.deepStrictEqual((await user('/terminology', { file })).body, { elements: 0, mappings: 0 });
  assert.match((await user('/terminology', { file: { ...file, source: '' } })).body.error, /source/);
  assert.deepStrictEqual((await user(`/datasets/${data.id}/uncoded`)).body,
    [{ resourceType: 'Condition', text: 'sugar disease', records: 1 }]);
  const matches = async () => {
    const element = (await loadElements(pool, { index: 'dm@1', exposure: { element: 'dm@1' }, outcome: { element: 'dm@1' },
      include: [], exclude: [] })).get('dm@1');
    return events([record], element).length;
  };
  assert.strictEqual(await matches(), 0);
  assert.strictEqual((await user('/terminology/review', { text: 'sugar disease', elementId: 'dm' })).status, 200);
  assert.strictEqual(await matches(), 1);
  assert.deepStrictEqual((await user(`/datasets/${data.id}/uncoded`)).body, []);

  const { load, html } = await loadWeb(t);
  const { Review } = await load('screens/Terminology.jsx');
  const row = { resourceType: 'Condition', text: 'sugar disease', records: 1 };
  assert.match(html(Review, { row, canWrite: true, elements: [{ elementId: 'dm', name: 'Demo DM', resourceType: 'Condition' }] }), /Demo DM/);
});
