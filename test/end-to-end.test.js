// V1: the CKD / type 2 diabetes study (D5) from a new project to the dossier and its replay, through the API.
// Synthetic data with a planted association; the model is a stub.
const test = require('node:test');
const assert = require('node:assert');
const { setTimeout: wait } = require('node:timers/promises');
const { freshDb } = require('./helpers/db');
const { serve } = require('./helpers/server');
const { stubModel, stubAsk, SECRET } = require('./helpers/model');
const { statisticsReply, evidenceReply, exploreReply } = require('./helpers/evidence');
const { finish } = require('./helpers/candidate');
const { demoProtocol } = require('./helpers/study');
const { definition, thresholds, approvedLogrank } = require('./helpers/cohortdef');
const { seedDemoElements } = require('../packages/core/context/terminology');
const { createUser } = require('../apps/api/auth');

test('CKD study end to end: the planted association is found and the replay matches', async (t) => {
  const pool = await freshDb(t);
  await seedDemoElements(pool);
  await stubModel(pool);
  const admin = (await createUser(pool, { username: 'adm', role: 'admin', password: 'correct-horse-1' })).id;
  const analysis = await approvedLogrank(pool, admin);
  const stub = stubAsk([{ action: 'tool', tool: 'run_plan', arguments: {} }, finish({ note: 'finished' }),
    statisticsReply(), evidenceReply(), exploreReply()]);
  const { signIn } = await serve(t, { pool, ask: stub.ask, secret: SECRET });
  const user = await signIn('researcher');
  const reviewer = await signIn('reviewer');
  const ok = async (call, path, body) => {
    const res = await call(path, body);
    assert.strictEqual(res.status, 200, `${path}: ${JSON.stringify(res.body)}`);
    return res.body;
  };

  const data = await ok(user, '/datasets/synthetic', { patients: 600, years: 3, seed: 20261225, name: 'ckd-demo' });
  const project = await ok(user, '/projects', { name: 'CKD' });
  const study = await ok(user, `/projects/${project.id}/studies`,
    { title: 'Progression of CKD in type 2 diabetes' });
  const content = { ...demoProtocol(), question: 'Is higher baseline blood pressure seen with faster eGFR decline?',
    cohort: definition(), thresholds: thresholds(), analyses: [analysis] };
  const version = await ok(user, `/studies/${study.id}/versions`, { content });
  for (const to of ['knowledge', 'designed', 'feasibility']) await ok(user, `/studies/${study.id}/state`, { to });
  await ok(user, `/versions/${version.id}/feasibility`, { datasetId: data.id });
  await ok(user, `/studies/${study.id}/state`, { to: 'protocol-ready' });
  await ok(reviewer, `/versions/${version.id}/approve`, { hash: version.hash });
  await ok(user, `/studies/${study.id}/mode`, { mode: 'auto' });
  await ok(user, `/studies/${study.id}/auto`, { action: 'start', datasetId: data.id });
  let state;
  for (let i = 0; i < 600; i += 1) {
    state = await ok(user, `/studies/${study.id}/auto`);
    if (!state.running) break;
    await wait(100);
  }
  assert.strictEqual(state.events[0].kind, 'finished', JSON.stringify(state.events[0]));

  const dossier = await ok(reviewer, `/studies/${study.id}/dossier`);
  const { exposed, unexposed } = dossier.results.find((r) => r.step === 'comparative').data;
  assert.ok(exposed.proportion > unexposed.proportion, `${exposed.proportion} v ${unexposed.proportion}`);
  const logrank = dossier.results.find((r) => r.step === 'analysis_1').data;
  assert.ok(logrank.test.p < 0.05, JSON.stringify(logrank.test));
  const replay = await ok(user, `/runs/${dossier.provenance.runId}/replay`, {});
  assert.strictEqual(replay.match, true);
});
