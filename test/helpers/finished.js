// An approved study with one finished run, and a stub model.
const path = require('node:path');
const { approvedStudy } = require('./cohortdef');
const { stubModel } = require('./model');
const { compile } = require('../../packages/core/execution/compile');
const { createRun, executeRun } = require('../../packages/core/execution/executor');
const { sandboxRunner } = require('../../packages/core/runtime/sandbox');
const { runFacts } = require('../../packages/core/agents/facts');

async function finishedRun(t) {
  const fixture = await approvedStudy(t);
  const { pool, version, data, researcher, study } = fixture;
  const plan = await compile(pool, { versionId: version.id, datasetId: data.id });
  const run = await createRun(pool, { planId: plan.id, userId: researcher.id });
  await executeRun(pool, { runId: run.id, userId: researcher.id, runner: sandboxRunner, root: path.join(__dirname, '../..') });
  const replies = [];
  const stub = await stubModel(pool, replies);
  const { facts } = await runFacts(pool, run.id, study.id);
  const fact = (name) => facts.find((f) => f.name === name);
  return { ...fixture, ...stub, replies, facts, fact, base: { pool, model: stub.model, studyId: study.id, userId: researcher.id, runId: run.id } };
}
module.exports = { finishedRun };
