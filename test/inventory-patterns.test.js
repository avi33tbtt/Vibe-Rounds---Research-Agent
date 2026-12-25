const test = require('node:test');
const assert = require('node:assert');
const inv = require('../capabilities/inventory/patterns.json');

test('patterns inventory: vendor modules exist and use no packages', () => {
  assert.strictEqual(inv.vendor.length, 5);
  for (const v of inv.vendor) {
    const m = inv.modules.find((x) => x.module === v.module);
    assert.ok(m.exports.includes(v.function), v.module);
    assert.ok(m.requires.every((r) => r.startsWith('.') || r.startsWith('node:')), v.module);
  }
});
