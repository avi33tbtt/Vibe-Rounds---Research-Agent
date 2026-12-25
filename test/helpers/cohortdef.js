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

const thresholds = () => ({
  patients: { pass: 50, weak: 20 }, availability: { pass: 0.9, weak: 0.7 }, uncodedShare: { pass: 0.05, weak: 0.2 },
  followUpShare: { pass: 0.8, weak: 0.5 }, measurableShare: { pass: 0.9, weak: 0.7 }, events: { pass: 20, weak: 10 },
  perGroup: { pass: 20, weak: 10 }, missingShare: { pass: 0.1, weak: 0.3 },
});

async function syntheticData(pool, patients = 200) {
  await seedDemoElements(pool);
  return importBundle(pool, `syn${patients}`, generate({ patients }));
}

// A study at protocol-ready with one version that carries the demo definition.
async function protocolStudy(t, changes = {}) {
  const { studyFixture, demoProtocol } = require('./study');
  const { addVersion } = require('../../packages/core/study/protocol');
  const fixture = await studyFixture(t);
  const data = await syntheticData(fixture.pool);
  const content = { ...demoProtocol(), cohort: definition(), thresholds: thresholds(), ...changes };
  const version = await addVersion(fixture.pool, { studyId: fixture.study.id, content, userId: fixture.researcher.id });
  await fixture.advance('knowledge', 'designed', 'feasibility', 'protocol-ready');
  return { ...fixture, data, content, version };
}

module.exports = { definition, thresholds, syntheticData, protocolStudy };
