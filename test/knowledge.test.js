const test = require('node:test');
const assert = require('node:assert');
const k = require('../packages/core/knowledge/knowledge');
const { studyFixture } = require('./helpers/study');

test('a published claim without a source is refused', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  const base = { studyId: study.id, text: 'demo claim' };
  await assert.rejects(k.addClaim(pool, { ...base, label: 'published_evidence' }), /needs a source/);
  await assert.rejects(k.addClaim(pool, { ...base, label: 'fact' }), /check constraint/);
  await k.addClaim(pool, { ...base, label: 'hypothesis' });
  // Placeholder identifier, not a real publication.
  const ref = await k.addReference(pool,
    { studyId: study.id, pmid: '1', title: 'demo', query: 'demo', retrievedOn: '2026-12-25' });
  await k.addClaim(pool, { ...base, label: 'published_evidence', sources: [{ referenceId: ref.id, passage: 'demo' }] });
  await assert.rejects(pool.query('DELETE FROM claim_source'), /append-only/);
  const h = await k.addHypothesis(pool, { studyId: study.id, text: 'demo', userId: researcher.id });
  await assert.rejects(k.setHypothesisStatus(pool, { id: h.id, status: 'proven' }), /check constraint/);
});
