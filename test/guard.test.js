const test = require('node:test');
const assert = require('node:assert');
const { freshDb } = require('./helpers/db');
const { guard } = require('../packages/core/agents/guard');

const shape = { object: { note: { text: 200 }, groups: { list: { object: { code: { code: true }, patients: { count: true } } } } } };

test('identifiers and small cells never leave', async (t) => {
  const pool = await freshDb(t);
  const d = (await pool.query("INSERT INTO dataset (name, snapshot_hash) VALUES ('d','h') RETURNING id")).rows[0];
  await pool.query("INSERT INTO fhir_resource VALUES ($1,'Patient','mrn00123','mrn00123',$2)",
    [d.id, JSON.stringify({ identifier: [{ value: 'NHS-998877' }] })]);
  const ok = { note: 'kidney decline', groups: [{ code: 'a', patients: 3 }, { code: 'b', patients: 0 }, { code: 'c', patients: 12 }] };
  assert.deepStrictEqual((await guard(pool, shape, ok)).groups.map((g) => g.patients), ['<5', 0, 12]);
  for (const note of ['see Patient/abc', 'ask a@b.org', 'about mrn00123.', 'id NHS-998877', 'f47ac10b-58cc-4372-a567-0e02b2c3d479']) {
    await assert.rejects(guard(pool, shape, { ...ok, note }), /not allowed to leave/, note);
  }
  await assert.rejects(guard(pool, shape, { ...ok, patientId: 'x' }), /not allowed: patientId/);
  await assert.rejects(guard(pool, shape, { ...ok, groups: [{ code: 'a', patients: 9, ids: [] }] }), /not allowed: ids/);
  await assert.rejects(guard(pool, shape, { ...ok, patientLevel: true }), /patient-level/);
});
