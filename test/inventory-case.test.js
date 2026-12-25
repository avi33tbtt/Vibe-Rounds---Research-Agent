const test = require('node:test');
const assert = require('node:assert');
const inv = require('../capabilities/inventory/case.json');

test('case inventory: every analytic has inputs, outputs and is marked patient-level', () => {
  assert.strictEqual(inv.analytics.length, 24);
  for (const a of inv.analytics) assert.ok(a.inputs.length && a.outputs.length && a.patientLevel === 'yes', a.id);
});
