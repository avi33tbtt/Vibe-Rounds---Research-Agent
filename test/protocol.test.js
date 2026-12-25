const test = require('node:test');
const assert = require('node:assert');
const { addVersion, validateProtocol, hashProtocol } = require('../packages/core/study/protocol');
const { studyFixture, demoProtocol } = require('./helpers/study');

test('schema refuses missing and unknown fields', () => {
  assert.deepStrictEqual(validateProtocol(demoProtocol()), []);
  assert.strictEqual(validateProtocol({ ...demoProtocol(), question: ' ', extra: 1 }).length, 2);
  assert.strictEqual(hashProtocol({ a: 1, b: 2 }), hashProtocol({ b: 2, a: 1 }));
});

test('versions are append-only and later ones need a reason', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  const add = (extra) => addVersion(pool, { studyId: study.id, content: demoProtocol(), userId: researcher.id, ...extra });
  assert.strictEqual((await add()).version, 1);
  await assert.rejects(add(), /check constraint/);
  assert.strictEqual((await add({ reason: 'clarified' })).version, 2);
  await assert.rejects(pool.query("UPDATE protocol_version SET content = '{}' WHERE version = 1"), /append-only/);
  await assert.rejects(pool.query('DELETE FROM protocol_version'), /append-only/);
});
