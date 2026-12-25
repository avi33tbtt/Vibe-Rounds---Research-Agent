const test = require('node:test');
const assert = require('node:assert');
const { addVersion } = require('../packages/core/study/protocol');
const { approve, assertRunnable } = require('../packages/core/study/approval');
const { studyFixture, demoProtocol } = require('./helpers/study');

test('unapproved or edited versions cannot run', async (t) => {
  const { pool, study, researcher, reviewer, advance, state } = await studyFixture(t);
  const add = (extra) => addVersion(pool, { studyId: study.id, content: demoProtocol(), userId: researcher.id, ...extra });
  await advance('knowledge', 'designed', 'feasibility', 'protocol-ready');
  const v1 = await add();
  await assert.rejects(assertRunnable(pool, v1.id), /not approved/);
  await assert.rejects(advance('approved'), /not approved/);
  const ok = { versionId: v1.id, hash: v1.hash, userId: reviewer.id };
  await assert.rejects(approve(pool, { ...ok, hash: 'wrong' }), /hash does not match/);
  await assert.rejects(approve(pool, { ...ok, userId: researcher.id }), /cannot approve/);
  await approve(pool, ok);
  assert.strictEqual((await assertRunnable(pool, v1.id)).version, 1);

  await advance('running');
  const v2 = await add({ reason: 'changed outcome' });
  assert.strictEqual(await state(), 'protocol-ready');
  await assert.rejects(assertRunnable(pool, v1.id), /edited after/);
  await assert.rejects(assertRunnable(pool, v2.id), /not approved/);
});
