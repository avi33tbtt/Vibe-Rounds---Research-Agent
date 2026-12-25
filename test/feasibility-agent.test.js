const test = require('node:test');
const assert = require('node:assert');
const { studyFixture } = require('./helpers/study');
const { stubModel } = require('./helpers/model');
const { designReplies, cohortReplies, criteria, finish } = require('./helpers/candidate');
const { syntheticData, thresholds } = require('./helpers/cohortdef');
const { designCandidates } = require('../packages/core/agents/design');
const { defineCohort } = require('../packages/core/agents/cohort');
const { compareCandidates } = require('../packages/core/agents/feasibility');

const lenient = () => Object.fromEntries(Object.entries(thresholds()).map(([k]) => [k,
  ['patients', 'events', 'perGroup'].includes(k) ? { pass: 5, weak: 5 }
    : ['uncodedShare', 'missingShare'].includes(k) ? { pass: 1, weak: 1 } : { pass: 0, weak: 0 }]));

test('compares on counts; a failing choice is refused; an alternative says what is lost', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  const data = await syntheticData(pool);
  const replies = [...designReplies('retrospective_cohort'), ...cohortReplies()];
  const { model, sent } = await stubModel(pool, replies);
  const base = { pool, model, studyId: study.id, userId: researcher.id, datasetId: data.id };
  const [c] = await designCandidates({ ...base, question: 'q' });
  await defineCohort({ ...base, candidateId: c.id });
  const definition = { ...criteria, baselineDays: 0, followUp: { minDays: 180 } };
  replies.push({ action: 'tool', tool: 'assess_alternative', arguments: { candidate: c.id, definition } },
    finish({ chosen: -1, why: 'shorter follow-up' }), finish({ chosen: -1, why: 'shorter follow-up', noLongerAnswers: 'year-long change' }));
  const out = await compareCandidates({ ...base, thresholds: lenient() });
  assert.strictEqual(out.chosen.alternative, true);
  assert.strictEqual(out.noLongerAnswers, 'year-long change');
  assert.ok(sent.at(-1).user.includes('no longer answers'));
  assert.ok(!sent.some((m) => /proportion|hazard|mean/i.test(m.user)));

  const strict = thresholds();
  strict.patients = { pass: 100000, weak: 100000 };
  replies.push(finish({ chosen: c.id, why: 'x' }), finish({ chosen: 0, why: 'none is feasible' }));
  assert.strictEqual((await compareCandidates({ ...base, thresholds: strict })).chosen, null);
  await assert.rejects(compareCandidates({ ...base, thresholds: {} }), /thresholds/);
});
