const test = require('node:test');
const assert = require('node:assert');
const { studyFixture } = require('./helpers/study');
const { stubModel } = require('./helpers/model');
const { runAgent } = require('../packages/core/agents/loop');
const { knowledgeRole, gapRole, publishedClaims } = require('../packages/core/agents/knowledge');
const { addReference, addClaim } = require('../packages/core/knowledge/knowledge');

test('findings rest on given claims; gaps are stored as hypotheses', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  const ref = await addReference(pool, { studyId: study.id, pmid: '1', title: 'invented', query: 'q', retrievedOn: '2026-12-25' });
  const c = await addClaim(pool, { studyId: study.id, label: 'published_evidence', text: 'Invented finding.',
    sources: [{ referenceId: ref.id, passage: 'an invented passage about decline' }] });
  const finish = (output) => ({ action: 'finish', output });
  const { model, sent } = await stubModel(pool, [
    finish({ established: [{ text: 'Made up.', claims: [999] }], unresolved: [] }),
    finish({ established: [{ text: 'Decline was described.', claims: [c.id] }], unresolved: [{ question: 'In whom?', claims: [c.id] }] }),
    finish({ gaps: [{ gap: 'Subgroups unknown.', hypothesis: 'Decline differs by group.', claims: [c.id] }] })]);
  const run = async (role, extra) => (await runAgent({ pool, model, role, studyId: study.id, userId: researcher.id,
    input: { question: 'q', claims: await publishedClaims(pool, study.id), ...extra } })).output;
  const known = await run(knowledgeRole, {});
  assert.match(sent[1].user, /claim ids you were given/);
  const { gaps } = await run(gapRole, { unresolved: known.unresolved.map((q) => q.question) });
  assert.strictEqual(gaps.length, 1);
  assert.strictEqual((await pool.query('SELECT status FROM hypothesis')).rows[0].status, 'proposed');
  assert.deepStrictEqual((await pool.query('SELECT label FROM claim ORDER BY id')).rows.map((r) => r.label),
    ['published_evidence', 'published_evidence', 'hypothesis']);
});
