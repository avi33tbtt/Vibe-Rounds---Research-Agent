const test = require('node:test');
const assert = require('node:assert');
const { addVersion } = require('../packages/core/study/protocol');
const { approve } = require('../packages/core/study/approval');
const r = require('../packages/core/study/run');
const { studyFixture, demoProtocol } = require('./helpers/study');

test('runs need approval and their records are append-only', async (t) => {
  const { pool, study, researcher, reviewer, advance, state } = await studyFixture(t);
  await advance('knowledge', 'designed', 'feasibility', 'protocol-ready');
  const v = await addVersion(pool, { studyId: study.id, content: demoProtocol(), userId: researcher.id });
  const go = () => r.startRun(pool, { versionId: v.id, userId: researcher.id });
  await assert.rejects(go(), /not approved/);
  await approve(pool, { versionId: v.id, hash: v.hash, userId: reviewer.id });
  const run = await go();
  assert.strictEqual(await state(), 'running');
  await r.addStep(pool, { runId: run.id, name: 'demo', status: 'started', detail: { n: 1 } });
  await r.addDecision(pool, { runId: run.id, actorKind: 'user', actor: 'res', text: 'demo' });
  await r.addDeviation(pool, { runId: run.id, reason: 'demo' });
  for (const table of ['run', 'step', 'decision', 'deviation']) {
    await assert.rejects(pool.query(`DELETE FROM ${table}`), /append-only/);
  }
});
