const test = require('node:test');
const assert = require('node:assert');
const { assess, thresholdProblems } = require('../packages/core/feasibility/assess');
const { thresholds, protocolStudy } = require('./helpers/cohortdef');

test('patient, variable and terminology dimensions, with the numbers behind them', async (t) => {
  const { pool, data, version, researcher } = await protocolStudy(t);
  const out = await assess(pool, { versionId: version.id, datasetId: data.id, userId: researcher.id });
  const d = out.dimensions;
  assert.deepStrictEqual([d.patient.status, d.terminology.status], ['pass', 'pass']);
  assert.strictEqual(d.variable.numbers.variables.length, 2);
  assert.deepStrictEqual(d.patient.threshold, thresholds().patients);
  assert.ok(!JSON.stringify(out).includes('syn-'));
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM feasibility')).rows[0].n, 1);
});

test('too few patients fails; thresholds come from the protocol and are checked', async (t) => {
  const strict = { ...thresholds(), patients: { pass: 5000, weak: 1000 } };
  const { pool, data, version, researcher } = await protocolStudy(t, { thresholds: strict });
  const out = await assess(pool, { versionId: version.id, datasetId: data.id, userId: researcher.id });
  assert.deepStrictEqual([out.dimensions.patient.status, out.verdict], ['fail', 'fail']);
  assert.match(thresholdProblems({ ...thresholds(), patients: { pass: 10, weak: 20 } }).join(), /looser/);
  assert.match(thresholdProblems({ ...thresholds(), patients: { pass: 2, weak: 1 } }).join(), /minimum/);
});

test('seven dimensions, and no effect estimate in any of them', async (t) => {
  const { pool, data, version, researcher } = await protocolStudy(t);
  const out = await assess(pool, { versionId: version.id, datasetId: data.id, userId: researcher.id });
  assert.deepStrictEqual(Object.keys(out.dimensions),
    ['patient', 'variable', 'terminology', 'temporal', 'outcome', 'statistical', 'bias']);
  const keys = [];
  const walk = (v) => v && typeof v === 'object' && Object.entries(v).forEach(([k, x]) => { keys.push(k); walk(x); });
  walk(out);
  assert.ok(!keys.some((k) => /ratio|odds|hazard|risk_?diff|difference|pvalue|estimate|coefficient|rate/i.test(k)));
  // Events appear once, as a total, never per exposure group.
  const { numbers } = out.dimensions.statistical;
  assert.deepStrictEqual(Object.keys(numbers), ['exposed', 'unexposed', 'events']);
  assert.strictEqual(typeof numbers.events, 'number');
});
