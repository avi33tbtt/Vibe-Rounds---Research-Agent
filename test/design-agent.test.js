const test = require('node:test');
const assert = require('node:assert');
const { studyFixture } = require('./helpers/study');
const { stubModel } = require('./helpers/model');
const { designReplies, finish, head } = require('./helpers/candidate');
const { designCandidates } = require('../packages/core/agents/design');

test('up to three candidates; interventional is marked not executable', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  const four = finish({ candidates: ['retrospective_cohort', 'interventional', 'case_control', 'cross_sectional'].map(head) });
  const { model, sent } = await stubModel(pool, [four, ...designReplies('retrospective_cohort', 'interventional')]);
  const made = await designCandidates({ pool, model, studyId: study.id, userId: researcher.id, question: 'What predicts decline?' });
  assert.match(sent[1].user, /list of the allowed size/);
  assert.deepStrictEqual(made.map((c) => [c.design, c.executable]), [['retrospective_cohort', true], ['interventional', false]]);
  assert.deepStrictEqual(made[0].content.exclude, []);
});
