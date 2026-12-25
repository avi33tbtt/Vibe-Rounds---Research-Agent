const test = require('node:test');
const assert = require('node:assert');
const { studyFixture } = require('./helpers/study');
const { stubModel } = require('./helpers/model');
const { designReplies, finish, methods } = require('./helpers/candidate');
const { definition, thresholds, syntheticData, approvedLogrank } = require('./helpers/cohortdef');
const { createUser } = require('../apps/api/auth');
const { designCandidates } = require('../packages/core/agents/design');
const { draftProtocol } = require('../packages/core/agents/protocol');
const { assertRunnable } = require('../packages/core/study/approval');

test('drafts a version that still needs approval, with analyses pinned by code', async (t) => {
  const { pool, study, researcher } = await studyFixture(t);
  await syntheticData(pool, 10);
  const admin = (await createUser(pool, { username: 'adm', role: 'admin', password: 'correct-horse-1' })).id;
  const logrank = await approvedLogrank(pool, admin);
  const parts = { ...methods, question: 'q', rationale: 'r', design: 'a randomised trial', exclude: '' };
  const replies = designReplies('retrospective_cohort');
  replies.push(finish({ parts, analyses: ['made_up'] }), finish({ parts, analyses: [logrank.capability] }));
  const { model } = await stubModel(pool, replies);
  const base = { pool, model, studyId: study.id, userId: researcher.id };
  const [c] = await designCandidates({ ...base, question: 'q' });
  const version = await draftProtocol({ ...base, thresholds: thresholds(),
    chosen: { candidateId: c.id, definition: definition(), demoValues: ['exposure.value'] } });
  assert.deepStrictEqual(version.content.analyses, [logrank]);
  assert.strictEqual(version.content.design, 'retrospective_cohort');
  assert.match(version.content.limitations.at(-1), /Demo values.*exposure\.value/);
  await assert.rejects(assertRunnable(pool, version.id), /not approved/);
});
