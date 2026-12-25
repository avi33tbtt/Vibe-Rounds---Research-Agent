const test = require('node:test');
const assert = require('node:assert');
const { cohortCounts, cohortRows, mask } = require('../packages/core/feasibility/cohort');
const { validateProtocol } = require('../packages/core/study/protocol');
const { freshDb } = require('./helpers/db');
const { demoProtocol } = require('./helpers/study');
const { definition, syntheticData } = require('./helpers/cohortdef');

test('a definition gives the same counts every time, checked against the records', async (t) => {
  const pool = await freshDb(t);
  const data = await syntheticData(pool);
  const counts = await cohortCounts(pool, data.id, definition());
  assert.deepStrictEqual(await cohortCounts(pool, data.id, definition()), counts);
  const ckd = (await pool.query(
    "SELECT count(DISTINCT patient_id)::int AS n FROM fhir_resource WHERE resource_type='Condition' AND resource_id LIKE '%-c2'")).rows[0].n;
  assert.strictEqual(counts.patients, 200);
  assert.strictEqual(counts.eligible, ckd);
  assert.ok(counts.exposure.exposed + counts.exposure.unexposed === counts.followedUp);
  const { followed } = await cohortRows(pool, data.id, definition());
  assert.ok(followed.every((r) => r.followDays >= 365 && r.index));
  assert.ok(!JSON.stringify(counts).includes('syn-'));
});

test('small counts are masked, and bad definitions are refused', async (t) => {
  assert.deepStrictEqual([mask(3), mask(0), mask(48, 50), mask(40, 50)], ['<5', 0, null, 40]);
  assert.deepStrictEqual(validateProtocol({ ...demoProtocol(), cohort: definition() }), []);
  const bad = { ...definition(), outcome: { element: 'egfr@1', kind: 'decline' }, index: 't2dm' };
  assert.match(validateProtocol({ ...demoProtocol(), cohort: bad }).join(), /format/);
  const pool = await freshDb(t);
  const data = await syntheticData(pool, 6);
  await assert.rejects(cohortCounts(pool, data.id, { ...definition(), index: 'nothing@1' }), /no such element/);
});
