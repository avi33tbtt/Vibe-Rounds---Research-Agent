const test = require('node:test');
const assert = require('node:assert');
const { finishedRun } = require('./helpers/finished');
const { finish } = require('./helpers/candidate');
const { reviewStatistics } = require('../packages/core/agents/statistics');

test('code checks; the agent comments with traceable, non-causal wording', async (t) => {
  const { pool, base, replies, sent, fact, facts } = await finishedRun(t);
  assert.ok(facts.some((f) => f.name === 'analysis.logrank_two_group.test.p'));
  const answer = (summary) => finish({ comments: [{ check: 'groups_reportable', comment: 'Both shown.' }], summary, exploratory: ['another window'] });
  replies.push(answer('Seen in 98765 patients.'), answer('High pressure causes decline.'),
    answer(`${fact('comparative.exposed.patients').value} exposed patients; this does not show cause.`));
  const out = await reviewStatistics(base);
  assert.match(sent[1].user, /98765 is not among/);
  assert.match(sent[2].user, /claims cause/);
  assert.strictEqual(out.checks.find((c) => c.name === 'sensitivity_declared').status, 'not_met');
  assert.strictEqual((await pool.query('SELECT kind FROM agent_report')).rows[0].kind, 'statistics');
});
