const test = require('node:test');
const assert = require('node:assert');
const { importBundle, describe, count, snapshot } = require('../packages/core/context/adapter');
const { generate, CODES, SYSTEMS } = require('../packages/core/context/synthetic');
const { freshDb } = require('./helpers/db');

test('import, describe, count and snapshot hash', async (t) => {
  const pool = await freshDb(t);
  const bundle = generate({ patients: 40, seed: 3 });
  const a = await importBundle(pool, 'a', bundle);
  const b = await importBundle(pool, 'b', { ...bundle, entry: [...bundle.entry].reverse() });
  assert.strictEqual(a.snapshot_hash, b.snapshot_hash);
  assert.strictEqual(await snapshot(pool, a.id), a.snapshot_hash);
  assert.deepStrictEqual(await count(pool, a.id, { resourceType: 'Patient' }), { resources: 40, patients: 40 });
  const egfr = await count(pool, a.id, { resourceType: 'Observation', system: SYSTEMS.loinc, code: CODES.egfr[1] });
  assert.strictEqual(egfr.patients, 40);
  assert.strictEqual((await count(pool, a.id)).resources, bundle.entry.length);
  assert.strictEqual((await describe(pool, a.id)).types.find((x) => x.resourceType === 'Patient').patients, 40);
  await assert.rejects(pool.query("UPDATE fhir_resource SET patient_id = 'x'"));
  await pool.query('DELETE FROM fhir_resource WHERE dataset_id = $1 AND resource_type = $2', [b.id, 'Condition']);
  await assert.rejects(snapshot(pool, b.id), /no longer matches/);
});

test('a bad bundle imports nothing', async (t) => {
  const pool = await freshDb(t);
  const patient = { resource: { resourceType: 'Patient', id: 'p1' } };
  for (const entry of [[patient, patient], [patient, { resource: { resourceType: 'Condition', id: 'c', subject: { reference: 'Patient/zz' } } }],
    [{ resource: { resourceType: 'Binary', id: 'b' } }], []]) {
    await assert.rejects(importBundle(pool, 'bad', { resourceType: 'Bundle', entry }));
  }
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM dataset')).rows[0].n, 0);
});
