// V2: a question the data cannot answer gets a stated reason and an alternative that says what it gives up.
const test = require('node:test');
const assert = require('node:assert');
const { studyFixture } = require('./helpers/study');
const { stubModel } = require('./helpers/model');
const { designReplies, cohortReplies, criteria, finish } = require('./helpers/candidate');
const { syntheticData, thresholds, definition, protocolStudy } = require('./helpers/cohortdef');
const { designCandidates } = require('../packages/core/agents/design');
const { defineCohort } = require('../packages/core/agents/cohort');
const { compareCandidates } = require('../packages/core/agents/feasibility');
const { assess } = require('../packages/core/feasibility/assess');

test('ten years of follow-up is infeasible on this data, with the numbers behind it', async (t) => {
  const { pool, version, researcher, data } = await protocolStudy(t, { cohort: { ...definition(), followUp: { minDays: 3650 } } });
  const out = await assess(pool, { versionId: version.id, datasetId: data.id, userId: researcher.id });
  assert.strictEqual(out.verdict, 'fail');
  assert.strictEqual(out.dimensions.temporal.status, 'fail');
  assert.strictEqual(out.dimensions.temporal.numbers.minDays, 3650);
});

test('the agent cannot choose it; its alternative says what is no longer answered', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  const data = await syntheticData(pool, 600);
  const replies = [...designReplies('retrospective_cohort'), ...cohortReplies()];
  const { model, sent } = await stubModel(pool, replies);
  const base = { pool, model, studyId: study.id, userId: researcher.id, datasetId: data.id };
  const [c] = await designCandidates({ ...base, question: 'q' });
  await defineCohort({ ...base, candidateId: c.id });
  // The stored candidate asks for one year; ten years is what cannot be met.
  await pool.query('INSERT INTO candidate_cohort (candidate_id, definition, demo_values) VALUES ($1,$2,$3)',
    [c.id, JSON.stringify({ ...criteria, followUp: { minDays: 3650 } }), '[]']);
  const shorter = { ...criteria, baselineDays: 0, followUp: { minDays: 365 } };
  replies.push(finish({ chosen: c.id, why: 'as asked' }),
    { action: 'tool', tool: 'assess_alternative', arguments: { candidate: c.id, definition: shorter } },
    finish({ chosen: -1, why: 'one year can be measured', noLongerAnswers: 'change over ten years' }));
  const out = await compareCandidates({ ...base, thresholds: thresholds() });
  assert.ok(sent.some((m) => /that one fails/.test(m.user)));
  assert.ok(out.reasons[0].failed.includes('temporal'));
  assert.strictEqual(out.chosen.alternative, true);
  assert.strictEqual(out.chosen.definition.followUp.minDays, 365);
  assert.strictEqual(out.noLongerAnswers, 'change over ten years');
});
