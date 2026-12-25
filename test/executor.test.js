const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { compile } = require('../packages/core/execution/compile');
const { createRun, executeRun, cancelRun, continueRun, replayRun, runLog } = require('../packages/core/execution/executor');
const { deviate, deviations } = require('../packages/core/execution/deviations');
const { approve } = require('../packages/core/study/approval');
const { addVersion } = require('../packages/core/study/protocol');
const { sandboxRunner } = require('../packages/core/runtime/sandbox');
const { approvedStudy } = require('./helpers/cohortdef');

const root = path.join(__dirname, '..');

async function ready(t) {
  const fixture = await approvedStudy(t);
  const { pool, version, data, researcher } = fixture;
  const plan = await compile(pool, { versionId: version.id, datasetId: data.id });
  const run = await createRun(pool, { planId: plan.id, userId: researcher.id });
  const go = (runner = sandboxRunner) => executeRun(pool, { runId: run.id, userId: researcher.id, runner, root });
  const names = async (status) => (await runLog(pool, run.id)).steps.filter((s) => s.status === status).map((s) => s.name);
  return { ...fixture, plan, run, go, names };
}

test('runs every step, logs it, and does not run a finished step twice', async (t) => {
  const { pool, run, go, names, state } = await ready(t);
  assert.strictEqual((await go()).status, 'succeeded');
  assert.deepStrictEqual(await names('succeeded'), ['data', 'cohort', 'describe', 'analysis_1', 'descriptive', 'comparative',
    'longitudinal', 'missingness', 'run']);
  assert.strictEqual(await state(), 'evaluating');
  const log = await runLog(pool, run.id);
  const analysis = log.steps.find((s) => s.name === 'analysis_1' && s.status === 'succeeded').detail;
  assert.strictEqual(analysis.outputs.groups.length, 2);
  assert.ok(!JSON.stringify(log).includes('syn-'));
  assert.strictEqual((await go()).status, 'succeeded');
  assert.strictEqual((await runLog(pool, run.id)).steps.length, log.steps.length);
});

test('a failed step is retried on resume, from where it stopped', async (t) => {
  const { go, names } = await ready(t);
  const broken = await go(async () => { throw new Error('runtime down'); });
  assert.deepStrictEqual([broken.status, broken.step, broken.reason], ['failed', 'analysis_1', 'runtime down']);
  assert.strictEqual((await go()).status, 'succeeded');
  assert.deepStrictEqual(await names('retried'), ['analysis_1']);
  assert.strictEqual((await names('started')).filter((n) => n === 'cohort').length, 1);
});

test('a cancelled run stays cancelled, also when cancelled while running', async (t) => {
  const { pool, run, researcher, go, names } = await ready(t);
  const during = await go(async (...args) => {
    await cancelRun(pool, { runId: run.id, userId: researcher.id });
    return sandboxRunner(...args);
  });
  assert.strictEqual(during.status, 'cancelled');
  assert.strictEqual((await go()).status, 'cancelled');
  assert.ok(!(await names('succeeded')).includes('run'));
  await assert.rejects(cancelRun(pool, { runId: run.id, userId: researcher.id }), /already been cancelled/);
});

test('a changed outcome pauses the run until the new version is approved', async (t) => {
  const { pool, run, version, researcher, reviewer, go, names } = await ready(t);
  const content = { ...version.content, outcomes: ['another outcome'] };
  await assert.rejects(deviate(pool, { runId: run.id, content, reason: ' ', userId: researcher.id }), /reason/);
  const paused = await deviate(pool, { runId: run.id, content, reason: 'outcome redefined', userId: researcher.id });
  assert.deepStrictEqual(paused.material, ['outcomes']);
  assert.strictEqual((await go()).status, 'paused');
  assert.deepStrictEqual(await names('succeeded'), []);
  await assert.rejects(continueRun(pool, { runId: run.id, userId: researcher.id }), /not approved/);
  const [d] = await deviations(pool, run.id);
  assert.deepStrictEqual([d.approved, d.version], [false, 3]);
  const next = (await pool.query('SELECT id, hash FROM protocol_version WHERE id = $1', [d.newVersionId])).rows[0];
  await approve(pool, { versionId: next.id, hash: next.hash, userId: reviewer.id });
  const after = await continueRun(pool, { runId: run.id, userId: researcher.id });
  assert.strictEqual(after.version_id, next.id);
  assert.strictEqual((await executeRun(pool, { runId: after.id, userId: researcher.id, runner: sandboxRunner, root })).status,
    'succeeded');
  assert.strictEqual((await go()).status, 'cancelled');
});

test('an edit during the last step does not let the run finish', async (t) => {
  const { pool, study, version, researcher, go, names } = await ready(t);
  const out = await go(async (...args) => {
    await addVersion(pool, { studyId: study.id, content: version.content, reason: 'late', userId: researcher.id });
    return sandboxRunner(...args);
  });
  assert.strictEqual(out.status, 'paused');
  assert.ok(!(await names('succeeded')).includes('run'));
});

test('replay gives the same hashes without changing the run, and shows what differs', async (t) => {
  const { pool, run, researcher, data, go } = await ready(t);
  const replay = () => replayRun(pool, { runId: run.id, userId: researcher.id, runner: sandboxRunner, root });
  await assert.rejects(replay(), /only a finished run/);
  await go();
  const before = (await runLog(pool, run.id)).steps.length;
  const same = await replay();
  assert.strictEqual(same.match, true);
  assert.ok(same.steps.every((s) => s.before === s.after));
  assert.strictEqual((await runLog(pool, run.id)).steps.length, before);
  await pool.query('DELETE FROM fhir_resource WHERE dataset_id = $1 AND resource_type = $2', [data.id, 'MedicationRequest']);
  const changed = await replay();
  assert.strictEqual(changed.match, false);
  assert.match(changed.steps[0].reason, /import hash/);
});
