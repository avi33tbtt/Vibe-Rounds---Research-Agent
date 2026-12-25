const test = require('node:test');
const assert = require('node:assert');
const { studyFixture } = require('./helpers/study');

test('legal moves are recorded; illegal ones are refused', async (t) => {
  const { pool, advance, state } = await studyFixture(t);
  await assert.rejects(advance('running'), /illegal transition/);
  await advance('knowledge', 'designed');
  await assert.rejects(advance('complete'), /illegal transition/);
  await assert.rejects(pool.query("UPDATE study SET state = 'approved'"), /illegal transition/);
  assert.strictEqual(await state(), 'designed');
  assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM study_event')).rows[0].n, 2);
});
