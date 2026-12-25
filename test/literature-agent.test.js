const test = require('node:test');
const assert = require('node:assert');
const { studyFixture } = require('./helpers/study');
const { stubModel } = require('./helpers/model');
const { pmc } = require('./helpers/pmc');
const { runAgent } = require('../packages/core/agents/loop');
const { literatureRole } = require('../packages/core/agents/literature');

test('a claim needs a saved reference and a passage from its abstract', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  const passage = 'albuminuria preceded faster decline';
  const claim = (over) => ({ action: 'finish', output: { claims: [{ ref: '11111', passage, text: 'Albuminuria came before faster decline.', ...over }] } });
  const tool = (name, args) => ({ action: 'tool', tool: name, arguments: args });
  const { model, sent } = await stubModel(pool, [tool('search_literature', { query: 'albuminuria' }), claim(),
    tool('save_reference', { ref: '11111' }), claim({ passage: 'albuminuria causes all decline' }),
    claim({ text: 'Decline was 40% faster.' }), claim()]);
  const { output } = await runAgent({ pool, model, role: literatureRole(pmc()), studyId: study.id, userId: researcher.id,
    input: { question: 'What predicts decline?' } });
  assert.strictEqual(output.claims.length, 1);
  assert.match(sent[2].user, /has not been saved/);
  assert.match(sent[4].user, /is not in its abstract/);
  assert.match(sent[5].user, /40 is not in the passage/);
  const rows = (await pool.query('SELECT c.label, s.passage FROM claim c JOIN claim_source s ON s.claim_id = c.id')).rows;
  assert.deepStrictEqual(rows, [{ label: 'published_evidence', passage }]);
});
