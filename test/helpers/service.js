// A stand-in Cohort and Case app, and approved service capabilities pinned to what they give.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { connect } = require('../../connectors/base');
const { serviceBinding, buildHash } = require('../../connectors/service');
const registry = require('../../packages/core/capability/registry');
const { runStaticGates } = require('../../packages/core/capability/gates');
const { runValidationGate } = require('../../packages/core/capability/validation');
const { approve } = require('../../packages/core/capability/permission');
const { sha256 } = require('../../packages/core/canonical');
const { fakeApp } = require('./app');
const { fakeCohort } = require('./cohort');
const { freshDb } = require('./db');
const { market } = require('./market');
const { syncContent } = require('../../connectors/marketplace/content');
const { readNeeds } = require('../../packages/core/context/needs');
const { importBundle } = require('../../packages/core/context/adapter');
const { generate } = require('../../packages/core/context/synthetic');
const { createUser } = require('../../apps/api/auth');
const template = require('../../capabilities/service/cohort_condition_prevalence/manifest.json');

async function fakeServices(t) {
  const state = fakeCohort();
  state.routes['GET /api/analytics/catalog'] = () => [200, { analytics: [{ id: 'condition_prevalence' }] }];
  state.routes['GET /api/case-analytics/catalog'] = () => [200, { analytics: [{ id: 'lab-trends' }] }];
  state.routes['GET /api/db-overview'] = () => [200, { batches: [...state.batches].map(([batchId, held]) => {
    const n = (type) => [...held.values()].filter((r) => r.resourceType === type).length;
    return { batchId, overview: { Patients: n('Patient'), Conditions: n('Condition'),
      Observations: n('Observation'), Medications: n('MedicationRequest') } };
  }) }];
  state.routes['POST /api/case-analytics/run'] = ({ mode, cases }) => [200, { result: {
    mode, scope: { cases: [cases[0].split('/')[1]] }, sections: [{ id: 's', title: 'S', cols: ['A'], rows: [[1]] }],
  } }];
  const app = await fakeApp(t, state.routes);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vrr-svc-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const services = Object.fromEntries(['cohort', 'case'].map((name) => [name,
    serviceBinding(connect(name, app.options), { root, importPassword: 'import-password' })]));
  return { state, app, root, services };
}

// Takes one stand-in analytic through every gate and approves it.
async function approveService(pool, { root, services }, { app, operation, userId }) {
  const id = `${app}_${operation.replace(/-/g, '_')}`;
  const file = `capabilities/service/${id}/fixtures.json`;
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  const service = services[app];
  const dataset = { patients: 10, seed: 1 };
  const inputs = { mode: 'v2', ...(app === 'case' && { patientId: 'syn-1-1' }) };
  const write = (expected) => {
    const text = JSON.stringify({ dataset, cases: [{ inputs, expected }] });
    fs.writeFileSync(path.join(root, file), text);
    return text;
  };
  // Run once to learn what the stand-in gives, as the manifest script does for a real app.
  const { fixtureDataset, APPS } = require('../../connectors/service');
  const load = await fixtureDataset(pool, service.conn, dataset, 'import-password');
  const out = await APPS[app].run(service.conn, operation,
    { ...inputs, batchId: load.batch, ...(load.cohortId && { cohortId: load.cohortId }) });
  const text = write(sha256(APPS[app].pinned(out)));
  const t = (type) => ({ type });
  const manifest = {
    ...template, capability_id: id, binding: { connector: app, operation, files: [file] },
    integrity: { sha256: buildHash((await service.conn.buildIdentity()).fingerprint, text) },
    permissions: { data: 'read', network: [app], patient_level_output: app === 'case' },
    ...(app === 'case' && {
      inputs: { batchId: t('string'), patientId: t('string'), mode: t('string') },
      outputs: { patientLevel: t('boolean'), analytic: t('string'), mode: t('string'), batchId: t('string'),
        patientId: t('string'), asOf: t(['string', 'null']), sections: t('array') },
    }),
  };
  const row = await registry.index(pool, manifest);
  await runStaticGates(pool, row.id, { root, service });
  const result = await runValidationGate(pool, row.id, { root, service, userId });
  if (!result.passed) throw new Error(result.errors.join('; '));
  await approve(pool, row.id, { userId, scope: { data: 'read', network: [app] } });
}

// A database with a dataset, a Marketplace of the given items and an admin.
async function setup(t, files) {
  const pool = await freshDb(t);
  const fake = await fakeServices(t);
  const data = await importBundle(pool, 'syn', generate({ patients: 20 }));
  await syncContent(pool, market(t, files).dir);
  await readNeeds(pool);
  const userId = (await createUser(pool, { username: 'admin', role: 'admin', password: 'correct-horse-1' })).id;
  return { pool, fake, data, userId };
}

module.exports = { fakeServices, approveService, setup };
