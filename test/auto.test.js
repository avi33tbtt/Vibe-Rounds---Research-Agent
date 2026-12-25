const test = require('node:test');
const assert = require('node:assert');
const { approvedStudy, protocolStudy } = require('./helpers/cohortdef');
const { stubModel } = require('./helpers/model');
const { finish } = require('./helpers/candidate');
const { statisticsReply, evidenceReply, exploreReply } = require('./helpers/evidence');
const { autoRun, control } = require('../packages/core/agents/auto');

const execute = [{ action: 'tool', tool: 'run_plan', arguments: {} }, finish({ note: 'finished' })];
const all = () => [...execute, statisticsReply(), evidenceReply(), exploreReply()];
const kinds = async (pool) => (await pool.query('SELECT kind FROM auto_event ORDER BY id')).rows.map((r) => r.kind);

async function setup(t, fixture = approvedStudy) {
  const f = await fixture(t);
  const replies = [];
  const stub = await stubModel(f.pool, replies);
  const options = { pool: f.pool, model: stub.model, studyId: f.study.id, userId: f.researcher.id, datasetId: f.data?.id };
  return { ...f, ...stub, replies, options, ask: (kind) => control(f.pool, { studyId: f.study.id, userId: f.researcher.id, kind }) };
}

test('runs from approval to dossier', async (t) => {
  const { pool, replies, options } = await setup(t);
  replies.push(...all());
  assert.strictEqual((await autoRun(options)).status, 'finished');
  assert.strictEqual((await pool.query('SELECT state FROM study')).rows[0].state, 'complete');
});

test('waits for approval and never approves', async (t) => {
  const { pool, options, sent } = await setup(t, protocolStudy);
  assert.strictEqual((await autoRun(options)).status, 'waiting');
  assert.strictEqual(sent.length, 0);
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM approval')).rows[0].n, 0);
});

test('pause holds at the next stage and a new start carries on', async (t) => {
  const { pool, replies, options, ask } = await setup(t);
  replies.push(...all());
  const out = await autoRun({ ...options, model: { call: async (request) => {
    if (request.role === 'statistics') await ask('pause');
    return options.model.call(request);
  } } });
  assert.strictEqual(out.status, 'paused');
  assert.strictEqual(replies.length, 2);
  assert.strictEqual((await autoRun(options)).status, 'finished');
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM run')).rows[0].n, 1);
});

test('stop ends a stage in progress', async (t) => {
  const { pool, replies, options, ask } = await setup(t);
  replies.push(...all());
  const out = await autoRun({ ...options, model: { call: async (request) => {
    const reply = await options.model.call(request);
    if (request.role === 'execution') await ask('stop');
    return reply;
  } } });
  assert.strictEqual(out.status, 'stopped');
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM agent_report')).rows[0].n, 0);
  assert.ok((await kinds(pool)).includes('stop'));
});
