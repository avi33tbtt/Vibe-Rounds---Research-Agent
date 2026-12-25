const test = require('node:test');
const assert = require('node:assert');
const { connect } = require('../connectors/base');
const { evaluatePathway } = require('../connectors/pathway');
const { fakeApp } = require('./helpers/app');

const pathway = {
  key: 'ckd', title: 'CKD review', status: 'starter', appliesWhen: { conditions: ['ckd', 'chronic kidney disease'] },
  steps: [{ analytic: 'lab-trends' }, { analytic: 'what-changed', params: { since: '{x}' } }, { analytic: 'gone' }],
};

test('checks criteria, runs the steps and gives the events in order', async (t) => {
  let problem = 'Chronic kidney disease';
  const sections = {
    'problem-list': () => [{ id: 'p', cols: ['Case', 'Code', 'Name (demo dictionary)'], rows: [['p1', '1', problem]] }],
    'lab-trends': () => [],
    'case-pathway': () => [{ id: 'events', cols: ['Case', 'Date', 'Lane', 'Event', 'Days since first event'], rows: [['p1', '2020-01-01', 'Labs', 'First', 0]] }],
  };
  const app = await fakeApp(t, {
    'POST /api/case-analytics/run': ({ id }) => (sections[id]
      ? [200, { result: { mode: 'v4', scope: { cases: ['p1'] }, sections: sections[id]() } }]
      : [404, { error: 'no such analytic' }]),
  });
  const c = connect('case', app.options);
  const ask = { pathway, batchId: 'b1', patientId: 'p1' };
  const r = await evaluatePathway(c, ask);
  assert.strictEqual(r.patientLevel, true);
  assert.strictEqual(r.criteria.status, 'met');
  assert.deepStrictEqual(r.steps.map((s) => s.status), ['ran', 'skipped', 'skipped']);
  assert.deepStrictEqual(r.progression[0], { date: '2020-01-01', lane: 'Labs', event: 'First', daysSinceFirst: 0 });

  problem = 'Asthma';
  const other = await evaluatePathway(c, ask);
  assert.strictEqual(other.criteria.status, 'no_record');
  assert.ok(other.steps.every((s) => s.status === 'skipped'));
});
