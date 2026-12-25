const test = require('node:test');
const assert = require('node:assert');
const { compile } = require('../packages/core/execution/compile');
const { approvedStudy, protocolStudy } = require('./helpers/cohortdef');

test('an approved protocol compiles to the same step graph every time', async (t) => {
  const { pool, version, data } = await approvedStudy(t);
  const plan = await compile(pool, { versionId: version.id, datasetId: data.id });
  assert.deepStrictEqual(plan.steps.map((s) => [s.id, s.needs]),
    [['data', []], ['cohort', ['data']], ['describe', ['cohort']], ['analysis_1', ['cohort']],
      ...['descriptive', 'comparative', 'longitudinal', 'missingness'].map((id) => [id, ['cohort']])]);
  assert.strictEqual(plan.steps[3].feed, 'groups');
  assert.strictEqual((await compile(pool, { versionId: version.id, datasetId: data.id })).id, plan.id);
});

test('an unapproved version is not compiled', async (t) => {
  const { pool, version, data } = await protocolStudy(t);
  await assert.rejects(compile(pool, { versionId: version.id, datasetId: data.id }), /not approved/);
});
