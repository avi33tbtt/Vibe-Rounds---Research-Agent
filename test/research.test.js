const test = require('node:test');
const assert = require('node:assert');
const { runOnPopulation } = require('../connectors/research');
const { loadDataset } = require('../connectors/load');
const { approveService, setup } = require('./helpers/service');

const moduleItem = { schema: 'vibe-rounds-disease-module/1', key: 'condition', analytics: ['prevalence', 'unknown'] };

test('a population run records the content and capability checksums', async (t) => {
  const { pool, fake, data, userId } = await setup(t, { 'fhir/m.json': ['disease-module', moduleItem] });
  const ask = { datasetId: data.id, role: 'disease-module', itemId: 'condition', userId, services: fake.services };
  await assert.rejects(runOnPopulation(pool, ask), /blocked/);
  await approveService(pool, fake, { app: 'cohort', operation: 'condition_prevalence', userId });
  await loadDataset(pool, fake.services.cohort.conn, { datasetId: data.id, importPassword: 'import-password' });
  const out = await runOnPopulation(pool, ask);
  assert.strictEqual(out.status, 'partial');
  assert.strictEqual(out.patientLevel, false);
  const [{ provenance, status }] = out.results;
  assert.strictEqual(status, 'ok');
  assert.strictEqual(provenance.content.sha256, out.item.sha256);
  assert.match(provenance.checksum, /^[0-9a-f]{64}$/);
  const stored = (await pool.query('SELECT provenance FROM capability_execution')).rows[0].provenance;
  assert.deepStrictEqual(stored, provenance);
});
