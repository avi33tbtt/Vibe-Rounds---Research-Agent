const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { runOnPatient, runOnPopulation } = require('../connectors/research');
const { assertModelSafe } = require('../packages/core/context/patient');
const { approve } = require('../packages/core/capability/permission');
const { sandboxRunner } = require('../packages/core/runtime/sandbox');
const { checkedCapability } = require('./helpers/capability');
const rulesManifest = require('../capabilities/rules/manifest.json');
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

test('a form is filled from one record, and the output is kept from models', async (t) => {
  const loinc = (code) => [{ system: 'http://loinc.org', code }];
  const form = { resourceType: 'Questionnaire', id: 'f', status: 'draft', item: [
    { linkId: 'hba1c', type: 'quantity', code: loinc('4548-4') },
    { linkId: 'other', type: 'quantity', code: loinc('0000-0') },
    { linkId: 'note', type: 'string' },
  ] };
  const rules = { resourceType: 'PlanDefinition', id: 'r', status: 'draft',
    action: [{ id: 'a', input: [{ codeFilter: [{ path: 'code', code: loinc('4548-4') }] }] }] };
  const { pool, data, userId } = await setup(t, { 'fhir/f.json': ['form', form], 'fhir/r.json': ['form-rules', rules] });
  const root = path.join(__dirname, '..');
  const id = await checkedCapability(pool, root, rulesManifest, { userId, runner: sandboxRunner });
  await approve(pool, id, { userId, scope: { data: 'read', network: [] } });

  const ask = { datasetId: data.id, patientId: 'syn-20261225-1', userId, runner: sandboxRunner, root };
  const out = await runOnPatient(pool, { ...ask, role: 'form', itemId: 'f' });
  assert.deepStrictEqual(out.fields.map((f) => f.status), ['recorded', 'unusable', 'no_record']);
  assert.ok(out.fields[0].records >= 1 && out.fields[0].latest.unit === '%');
  assert.strictEqual(out.patientLevel, true);
  assert.throws(() => assertModelSafe([{ wrapped: out }]), /patient-level/);

  const ran = await runOnPatient(pool, { ...ask, role: 'form-rules', itemId: 'r' });
  assert.strictEqual(ran.results[0].status, 'ok');
  assert.throws(() => assertModelSafe(ran.results[0]), /patient-level/);
  await assert.rejects(runOnPatient(pool, { ...ask, role: 'form', itemId: 'f', patientId: 'nobody' }), /no such patient/);
});
