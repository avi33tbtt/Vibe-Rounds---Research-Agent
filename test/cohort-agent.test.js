const test = require('node:test');
const assert = require('node:assert');
const { studyFixture } = require('./helpers/study');
const { stubModel } = require('./helpers/model');
const { designReplies, cohortReplies, criteria, finish } = require('./helpers/candidate');
const { syntheticData } = require('./helpers/cohortdef');
const { designCandidates } = require('../packages/core/agents/design');
const { defineCohort } = require('../packages/core/agents/cohort');

test('a definition over real elements only, with model numbers listed as demo', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  const data = await syntheticData(pool);
  const count = { action: 'tool', tool: 'count_cohort', arguments: criteria };
  const { model, sent } = await stubModel(pool, [...designReplies('retrospective_cohort', 'interventional'),
    finish({ ...criteria, index: 'nothing@1' }), count, ...cohortReplies()]);
  const base = { pool, model, studyId: study.id, userId: researcher.id };
  const [a, b] = await designCandidates({ ...base, question: 'q' });
  const made = await defineCohort({ ...base, datasetId: data.id, candidateId: a.id });
  assert.strictEqual(made.definition.followUp.minDays, 365);
  assert.deepStrictEqual(made.demo_values, ['followUp.minDays', 'baselineDays', 'exposure.value', 'outcome.percent']);
  assert.ok(sent.some((m) => m.user.includes('"eligible"')));
  assert.ok(sent.some((m) => m.user.includes('no such element')));
  await assert.rejects(defineCohort({ ...base, datasetId: data.id, candidateId: b.id }), /not executable/);
});
