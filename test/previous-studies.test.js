const test = require('node:test');
const assert = require('node:assert');
const { approvedStudy } = require('./helpers/cohortdef');
const { stubModel } = require('./helpers/model');
const { designReplies } = require('./helpers/candidate');
const { market } = require('./helpers/market');
const { syncContent } = require('../connectors/marketplace/content');
const { search, get } = require('../packages/core/context/search');
const { createStudy } = require('../packages/core/study/study');
const { designCandidates } = require('../packages/core/agents/design');

test('approved studies and templates are in layer 6, and design can look back', async (t) => {
  const { pool, researcher, study } = await approvedStudy(t);
  await syncContent(pool, market(t, { 'fhir/a.json': ['template', { key: 'ckd', title: 'CKD template', steps: [] }] }).dir);
  const [template] = await search(pool, 'knowledge', 'CKD template');
  assert.strictEqual((await get(pool, template.ref)).item_id, 'ckd');
  const earlier = (await search(pool, 'knowledge', 'demo study')).filter((h) => h.ref.startsWith('knowledge/study-'));
  assert.ok(earlier.length);

  const next = await createStudy(pool, { projectId: study.project_id, title: 'next', userId: researcher.id });
  const { model, sent } = await stubModel(pool, [{ action: 'tool', tool: 'previous_studies', arguments: { query: '' } },
    ...designReplies('retrospective_cohort')]);
  await designCandidates({ pool, model, studyId: next.id, userId: researcher.id, question: 'q' });
  assert.match(sent[1].user, /demo question/);
});
