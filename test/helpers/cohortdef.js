// A demo definition over the synthetic elements. Its thresholds are placeholders for tests, not clinical criteria.
const { importBundle } = require('../../packages/core/context/adapter');
const { generate } = require('../../packages/core/context/synthetic');
const { seedDemoElements } = require('../../packages/core/context/terminology');

const definition = () => ({
  index: 't2dm@1',
  include: [{ element: 'ckd@1' }],
  exclude: [],
  exposure: { element: 'sbp@1', op: '>=', value: 140 },
  outcome: { element: 'egfr@1', kind: 'decline', percent: 10 },
  followUp: { minDays: 365 },
});

async function syntheticData(pool, patients = 200) {
  await seedDemoElements(pool);
  return importBundle(pool, `syn${patients}`, generate({ patients }));
}

module.exports = { definition, syntheticData };
