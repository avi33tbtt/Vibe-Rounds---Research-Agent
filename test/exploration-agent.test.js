const test = require('node:test');
const assert = require('node:assert');
const { finishedRun } = require('./helpers/finished');
const { statisticsReply, exploreReply } = require('./helpers/evidence');
const { reviewStatistics } = require('../packages/core/agents/statistics');
const { reviewDiscovery } = require('../packages/core/agents/explore');

test('new items are exploratory hypotheses and the protocol is untouched', async (t) => {
  const { pool, base, replies, sent } = await finishedRun(t);
  const versions = async () => (await pool.query('SELECT count(*)::int AS n FROM protocol_version')).rows[0].n;
  const before = await versions();
  replies.push(statisticsReply());
  await reviewStatistics(base);
  replies.push(exploreReply('Low pressure prevents decline.'), exploreReply());
  const out = await reviewDiscovery(base);
  assert.match(sent[2].user, /claims cause/);
  assert.strictEqual(out.hypotheses[0].exploratory, true);
  assert.strictEqual((await pool.query('SELECT status FROM hypothesis WHERE id = $1', [out.hypotheses[0].hypothesisId])).rows[0].status, 'proposed');
  assert.strictEqual(await versions(), before);
});
