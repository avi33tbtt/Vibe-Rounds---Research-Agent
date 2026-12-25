const test = require('node:test');
const assert = require('node:assert');
const { measure, quality } = require('../packages/core/context/quality');
const { importBundle } = require('../packages/core/context/adapter');
const { generate, CODES } = require('../packages/core/context/synthetic');
const { freshDb } = require('./helpers/db');

const asOf = '2026-12-25';

test('coverage and follow-up on the synthetic set', async (t) => {
  const pool = await freshDb(t);
  const d = await importBundle(pool, 'q', generate({ patients: 100, seed: 5 }));
  const q = await quality(pool, d.id, { asOf });
  const of = (key) => q.coverage.find((c) => c.code === CODES[key][1]);
  assert.strictEqual(q.patients, 100);
  assert.strictEqual(of('egfr').share, 1);
  assert.ok(of('hba1c').share < 1);
  assert.ok(of('egfr').medianSpanDays >= 365);
  assert.ok(Object.values(q.issues).every((n) => n === 0), JSON.stringify(q.issues));
});

test('each defect is counted', () => {
  const subject = { reference: 'Patient/p' };
  const obs = (id, more) => ({ resourceType: 'Observation', id, subject, code: { coding: [{ system: 's', code: 'c' }] },
    effectiveDateTime: '2024-01-01', valueQuantity: { value: 1, unit: 'u' }, ...more });
  const q = measure([
    { resourceType: 'Patient', id: 'p', birthDate: '2000-01-01' }, { resourceType: 'Patient', id: 'n' },
    obs('1'), obs('2'), obs('3', { effectiveDateTime: undefined }), obs('4', { effectiveDateTime: '1990-01-01' }),
    obs('5', { effectiveDateTime: '2030-01-01' }), obs('6', { valueQuantity: undefined }),
    obs('7', { valueQuantity: { value: 2 } }), obs('8', { code: { text: 'free' }, valueQuantity: { value: 3, unit: 'u' } }),
  ], { asOf });
  assert.deepStrictEqual(q.issues, { patientsWithoutBirthDate: 1, patientsWithoutGender: 2, uncoded: 1, undated: 1,
    beforeBirth: 1, afterAsOf: 1, observationsWithoutValue: 1, valuesWithoutUnit: 1, duplicateObservations: 1 });
  assert.throws(() => measure([], {}), /asOf/);
});
