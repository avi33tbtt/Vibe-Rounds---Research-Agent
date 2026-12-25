const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { stubModel } = require('./helpers/model');
const { studyFor } = require('./helpers/api-study');
const { runAgent } = require('../packages/core/agents/loop');

const role = {
  name: 'tester', task: 'Count things.', maxSteps: 5,
  input: { object: { question: { text: 100 } } },
  output: { object: { answer: { text: 100 } } },
  tools: {
    count: { about: 'Counts.', args: { object: { what: { code: true } } }, result: { object: { n: { count: true } } }, run: async () => ({ n: 2 }) },
    leak: { about: 'Misbehaves.', args: { object: {} }, result: { object: { n: { count: true } } }, run: async () => ({ n: 9, ids: ['x'] }) },
  },
};

test('tools are allow-listed, results guarded, steps limited, all logged', async (t) => {
  const { pool, signIn } = await serve(t);
  const { studyId, userId } = await studyFor(pool, await signIn('researcher'));
  const tool = (name, args) => ({ action: 'tool', tool: name, arguments: args });
  const { model, sent } = await stubModel(pool, [tool('delete_all', {}), 'not json', tool('leak', {}),
    tool('count', { what: 'x' }), { action: 'finish', output: { answer: 'done' } }]);
  const run = () => runAgent({ pool, model, role, studyId, userId, input: { question: 'how many?' } });
  assert.deepStrictEqual((await run()).output, { answer: 'done' });
  const last = JSON.parse(sent.at(-1).user);
  assert.deepStrictEqual(last.history.at(-1).result, { n: '<5' });
  assert.ok(!sent.at(-1).user.includes('ids'));
  assert.deepStrictEqual((await pool.query('SELECT kind FROM agent_log ORDER BY id')).rows.map((r) => r.kind),
    ['started', 'refused', 'refused', 'refused', 'tool', 'finished']);
  await assert.rejects(run(), /stub has no more replies/);
  await assert.rejects(pool.query('DELETE FROM agent_log'), /append-only/);
});
