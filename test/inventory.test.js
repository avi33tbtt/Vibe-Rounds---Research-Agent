const test = require('node:test');
const assert = require('node:assert');
const cohort = require('../capabilities/inventory/cohort.json');

test('cohort inventory: every entry has id, inputs, outputs and a patient-level answer', () => {
  assert.strictEqual(cohort.analytics.length, 68);
  assert.strictEqual(new Set(cohort.analytics.map((a) => a.id)).size, 68);
  for (const a of cohort.analytics) {
    assert.ok(Array.isArray(a.inputs) && a.outputs.length, a.id);
    assert.ok(['yes', 'no'].includes(a.patientLevel), a.id);
  }
});
