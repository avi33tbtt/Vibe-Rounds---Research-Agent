// M7: new Marketplace items are indexed, resolved and run on both scopes by the same code as every other item.
const test = require('node:test');
const assert = require('node:assert');
const { runOnPatient, runOnPopulation } = require('../connectors/research');
const { resolve } = require('../packages/core/context/resolver');
const { syncContent } = require('../connectors/marketplace/content');
const { readNeeds } = require('../packages/core/context/needs');
const { loadDataset } = require('../connectors/load');
const { market } = require('./helpers/market');
const { approveService, setup } = require('./helpers/service');

const trial = {
  'fhir/trial-module.json': ['disease-module', { schema: 'vibe-rounds-disease-module/1', key: 'trial', analytics: ['prevalence'],
    status: 'draft' }],
  'fhir/trial-template.json': ['template', { key: 'trial', steps: [{ analytic: 'lab-trends' }] }],
  'fhir/trial-form.json': ['form', { resourceType: 'Questionnaire', id: 'trial', status: 'draft',
    item: [{ linkId: 'hba1c', type: 'quantity', code: [{ system: 'http://loinc.org', code: '4548-4' }] }] }],
};

test('trial items added to a Marketplace run on a population and on one patient', async (t) => {
  const { pool, fake, data, userId } = await setup(t, {});
  await approveService(pool, fake, { app: 'cohort', operation: 'condition_prevalence', userId });
  await approveService(pool, fake, { app: 'case', operation: 'lab-trends', userId });
  for (const app of ['cohort', 'case']) {
    await loadDataset(pool, fake.services[app].conn, { datasetId: data.id, importPassword: 'import-password' });
  }
  const base = { datasetId: data.id, userId, services: fake.services };
  assert.deepStrictEqual(await resolve(pool, base), []);

  // The analytic id of a module is <key>_<name>, so the module is keyed to reach the approved condition_prevalence.
  trial['fhir/trial-module.json'][1].key = 'condition';
  await syncContent(pool, market(t, trial).dir);
  await readNeeds(pool);
  assert.deepStrictEqual((await resolve(pool, base)).map((i) => i.status), ['ready', 'ready', 'ready']);

  const patientId = 'syn-20261225-1';
  const run = async (role, itemId) => [await runOnPopulation(pool, { ...base, role, itemId }),
    await runOnPatient(pool, { ...base, role, itemId, patientId })];
  const [modulePop] = await run('disease-module', 'condition');
  assert.strictEqual(modulePop.results[0].status, 'ok');
  const [, templateOne] = await run('template', 'trial');
  assert.strictEqual(templateOne.results[0].status, 'ok');
  const [formPop, formOne] = await run('form', 'trial');
  assert.ok(formPop.fields[0].patients === null || formPop.fields[0].patients >= 5);
  assert.strictEqual(formOne.fields[0].status, 'recorded');
});
