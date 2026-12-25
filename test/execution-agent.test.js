const test = require('node:test');
const assert = require('node:assert');
const { approvedStudy, protocolStudy } = require('./helpers/cohortdef');
const { stubModel } = require('./helpers/model');
const { finish } = require('./helpers/candidate');
const { executeStudy } = require('../packages/core/agents/execution');

const go = { action: 'tool', tool: 'run_plan', arguments: {} };
const done = finish({ note: 'finished' });

test('runs the approved plan once, within the budget', async (t) => {
  const { pool, study, data, researcher } = await approvedStudy(t);
  const { model, sent } = await stubModel(pool, [done, go, go, done, go, done], { maxRuns: 1 });
  const run = () => executeStudy({ pool, model, studyId: study.id, userId: researcher.id, datasetId: data.id });
  const out = await run();
  assert.strictEqual(out.status, 'succeeded');
  assert.match(sent[1].user, /run the plan first/);
  assert.match(sent[3].user, /already been run/);
  assert.strictEqual((await pool.query('SELECT actor_kind FROM decision WHERE run_id = $1', [out.runId])).rows[0].actor_kind, 'agent');
  await assert.rejects(run(), /run the plan first|stub has no more|step limit/);
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM run')).rows[0].n, 1);
});

test('nothing runs without approval', async (t) => {
  const { pool, study, data, researcher } = await protocolStudy(t);
  const { model } = await stubModel(pool, [go, done]);
  await assert.rejects(executeStudy({ pool, model, studyId: study.id, userId: researcher.id, datasetId: data.id }), /stopped/);
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM run')).rows[0].n, 0);
});
