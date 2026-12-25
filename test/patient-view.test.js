const test = require('node:test');
const assert = require('node:assert');
const { patientView, similar } = require('../packages/core/context/patient-view');
const { assertModelSafe } = require('../packages/core/context/patient');
const { freshDb } = require('./helpers/db');
const { syntheticData } = require('./helpers/cohortdef');

test('timeline, trends and similar patients for one record', async (t) => {
  const pool = await freshDb(t);
  const data = await syntheticData(pool);
  const view = await patientView(pool, { datasetId: data.id, patientId: 'syn-20261225-1' });
  assert.deepStrictEqual(view.timeline.map((e) => e.date), view.timeline.map((e) => e.date).sort());
  assert.ok(view.trends.length && view.trends.every((s) => s.points.length > 1));
  assert.ok(view.similar.patients >= 5 || view.similar.measures.length === 0);
  assert.ok(view.similar.measures.every((m) => m.patients === '<5' ? m.medianLatest === null : m.patients >= 5));
  assert.ok(!JSON.stringify(view.similar).includes('syn-'));
  assert.throws(() => assertModelSafe(view), /patient-level/);
});

test('groups under 5 are masked', () => {
  const person = (id) => ({ resourceType: 'Patient', id, gender: 'female', birthDate: '1960-01-01' });
  const group = (n) => Array.from({ length: n + 1 }, (_, i) => person(`p${i}`));
  assert.deepStrictEqual([similar(group(4), 'p0', []).patients, similar(group(5), 'p0', []).patients], ['<5', 5]);
  const series = [{ code: 's|c', unit: 'u' }];
  const [m] = similar(group(5), 'p0', series).measures;
  assert.deepStrictEqual([m.patients, m.medianLatest], ['<5', null]);
});
