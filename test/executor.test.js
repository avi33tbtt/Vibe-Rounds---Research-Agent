const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { compile } = require('../packages/core/execution/compile');
const { createRun, executeRun, cancelRun, runLog } = require('../packages/core/execution/executor');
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
  assert.deepStrictEqual(await names('succeeded'), ['data', 'cohort', 'describe', 'analysis_1', 'run']);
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

test('a protocol edited after the run started stops it', async (t) => {
  const { pool, study, version, researcher, go, names } = await ready(t);
  await addVersion(pool, { studyId: study.id, content: version.content, reason: 'changed', userId: researcher.id });
  const out = await go();
  assert.strictEqual(out.status, 'failed');
  assert.match(out.reason, /edited/);
  assert.deepStrictEqual(await names('succeeded'), []);
});
