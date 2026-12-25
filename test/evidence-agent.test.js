const test = require('node:test');
const assert = require('node:assert');
const { finishedRun } = require('./helpers/finished');
const { statisticsReply, evidenceReply } = require('./helpers/evidence');
const { reviewStatistics } = require('../packages/core/agents/statistics');
const { reviewEvidence } = require('../packages/core/agents/evidence');

test('findings are traceable and not causal; strength is set by code', async (t) => {
  const { pool, base, replies, sent } = await finishedRun(t);
  await assert.rejects(reviewEvidence(base), /statistical review/);
  replies.push(statisticsReply());
  await reviewStatistics(base);
  replies.push(evidenceReply('Seen in 98765 patients.'), evidenceReply('High pressure leads to decline.'),
    evidenceReply('Something was seen.', ['f999']), evidenceReply());
  const out = await reviewEvidence(base);
  assert.match(sent[2].user, /98765 is not among/);
  assert.match(sent[3].user, /claims cause/);
  assert.match(sent[4].user, /no figure f999/);
  assert.strictEqual(out.strength, 'very_limited');
  assert.match(out.limitations[0], /not proof of cause/);
  assert.match(out.literature, /nothing was compared/);
  assert.strictEqual(out.findings[0].figures[0].id, 'f1');
  const claims = (await pool.query("SELECT text FROM claim WHERE label = 'dataset_finding'")).rows;
  assert.deepStrictEqual(claims.map((c) => c.text), ['Both groups were counted.']);
});
