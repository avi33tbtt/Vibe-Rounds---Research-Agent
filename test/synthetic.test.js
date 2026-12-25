const test = require('node:test');
const assert = require('node:assert');
const { generate, CODES, PLANTED } = require('../packages/core/context/synthetic');
const { sha256 } = require('../packages/core/canonical');

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

function series(bundle, code) {
  const by = new Map();
  for (const { resource: r } of bundle.entry) {
    if (r.resourceType !== 'Observation' || r.code.coding[0].code !== code) continue;
    const list = by.get(r.subject.reference) || by.set(r.subject.reference, []).get(r.subject.reference);
    list.push([Date.parse(r.effectiveDateTime) / (365.25 * 86400000), r.valueQuantity.value]);
  }
  return by;
}
const slope = (s) => {
  const x = mean(s.map((p) => p[0]));
  const y = mean(s.map((p) => p[1]));
  return s.reduce((a, p) => a + (p[0] - x) * (p[1] - y), 0) / s.reduce((a, p) => a + (p[0] - x) ** 2, 0);
};

test('the seed fixes the data', () => {
  assert.strictEqual(sha256(generate({ patients: 50, seed: 1 })), sha256(generate({ patients: 50, seed: 1 })));
  assert.notStrictEqual(sha256(generate({ patients: 50, seed: 1 })), sha256(generate({ patients: 50, seed: 2 })));
});

test('the planted association and missingness are present', () => {
  const bundle = generate();
  const egfr = series(bundle, CODES.egfr[1]);
  const sbp = series(bundle, CODES.sbp[1]);
  const groups = [[], []];
  for (const [who, s] of egfr) groups[sbp.get(who)[0][1] >= PLANTED.sbpThreshold ? 1 : 0].push(slope(s));
  assert.ok(Math.abs(mean(groups[1]) - PLANTED.slopeExposed) < 0.5, String(mean(groups[1])));
  assert.ok(Math.abs(mean(groups[0]) - PLANTED.slopeUnexposed) < 0.5, String(mean(groups[0])));
  const patients = bundle.entry.filter((e) => e.resource.resourceType === 'Patient').length;
  assert.strictEqual(patients, 600);
  const hba1c = series(bundle, CODES.hba1c[1]);
  assert.ok(hba1c.size < patients, 'some patients never have HbA1c');
  const total = (m) => [...m.values()].reduce((a, s) => a + s.length, 0);
  assert.ok(total(hba1c) < 0.8 * total(egfr), 'HbA1c is recorded less often than eGFR');
});
