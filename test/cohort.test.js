const test = require('node:test');
const assert = require('node:assert');
const { connect } = require('../connectors/base');
const { runAnalytic, everyoneCohort } = require('../connectors/cohort');
const { fakeApp } = require('./helpers/app');
const { fakeCohort } = require('./helpers/cohort');

const ask = { analytic: 'condition_prevalence', batchId: 'b1', cohortId: 1 };

test('another active cohort does not change the result; small groups are masked', async (t) => {
  const state = fakeCohort();
  const app = await fakeApp(t, state.routes);
  const c = connect('cohort', app.options);
  const first = await runAnalytic(c, ask);
  state.activate(2);
  assert.deepStrictEqual(await runAnalytic(c, ask), first);
  assert.deepStrictEqual(first.sections[0].rows[1],
    { code: 'rare', display: 'Rare', patients: '<5', records: null, pct_of_patients: null });
  assert.ok(app.calls.every((x) => x.body.cohortId === 1 && x.body.drilldown === undefined));
});

test('refuses a missing cohort id and an answer for another scope', async (t) => {
  const state = fakeCohort();
  const app = await fakeApp(t, state.routes);
  const c = connect('cohort', app.options);
  await assert.rejects(runAnalytic(c, { ...ask, cohortId: undefined }), { code: 'config' });
  await assert.rejects(runAnalytic(c, { ...ask, analytic: 'medication_adherence' }), { code: 'config' });
  assert.strictEqual(app.calls.length, 0);
  await assert.rejects(runAnalytic(c, { ...ask, batchId: 'not_there' }), { code: 'scope' });
});

test('the everyone cohort is made once and leaves the active cohort as it was', async (t) => {
  const state = fakeCohort();
  state.activate(2);
  const c = connect('cohort', (await fakeApp(t, state.routes)).options);
  const id = await everyoneCohort(c, 'b2');
  assert.strictEqual(await everyoneCohort(c, 'b2'), id);
  assert.strictEqual(state.active(), 2);
});
