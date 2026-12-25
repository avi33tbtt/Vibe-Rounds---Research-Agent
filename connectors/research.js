// Runs a Marketplace item (PLAN §19). The item only chooses: what runs is what the resolver matched to approved
// capabilities, through execute(). There is no code per item.
const adapter = require('../packages/core/context/adapter');
const { resolve } = require('../packages/core/context/resolver');
const { canonical } = require('../packages/core/canonical');
const registry = require('../packages/core/capability/registry');
const { execute } = require('../packages/core/capability/execute');
const { verifyLoad } = require('./load');
const patient = require('../packages/core/context/patient');

// An id is only unique with its role: a pathway, a profile and a module may all be "ckd".
async function findItem(pool, { datasetId, role, itemId }) {
  const found = (await resolve(pool, { datasetId })).filter((i) => i.role === role && i.itemId === itemId);
  if (found.length !== 1) throw new Error(found.length ? `${role} ${itemId} is in both lists` : `no item ${role} ${itemId}`);
  return found[0];
}

const contentOf = ({ itemId, role, version, sha256, draft }) => ({ itemId, role, version, sha256, draft });

async function capabilityRow(pool, cap) {
  const rows = await registry.versions(pool, cap.capability);
  const row = rows.find((r) => r.sha256 === cap.checksum && r.version === cap.version);
  return registry.describe(pool, row.id);
}

async function runOnPopulation(pool, { datasetId, role, itemId, userId, services }) {
  const item = await findItem(pool, { datasetId, role, itemId });
  if (item.status === 'blocked') throw new Error(`${itemId} is blocked: ${item.gaps.map((g) => g.reason).join('; ')}`);
  const snapshot = await adapter.snapshot(pool, datasetId);
  const results = [];
  const skipped = [];
  let load = null;
  for (const cap of item.capabilities) {
    const service = services[cap.app];
    if (cap.app !== 'cohort') { skipped.push({ capability: cap.capability, reason: 'runs on one patient, not a population' }); continue; }
    if (!service) { skipped.push({ capability: cap.capability, reason: 'no connection to its app' }); continue; }
    load = load || await verifyLoad(pool, service.conn, datasetId);
    const { manifest } = await capabilityRow(pool, cap);
    const run = await execute(pool, {
      capabilityId: cap.capability, version: cap.version, service, userId,
      inputs: { batchId: load.batch, cohortId: load.cohortId, mode: service.modes(manifest)[0] },
      scope: { snapshot, content: contentOf(item) },
    });
    results.push({ analytic: cap.operation, ...run });
  }
  return {
    scope: 'population', patientLevel: false, label: 'dataset finding', item: contentOf(item),
    status: item.status, gaps: item.gaps, results, skipped,
    fields: await patient.fieldCoverage(pool, (await patient.itemRowOf(pool, item)).id,
      await adapter.resources(pool, datasetId)),
    ...(!results.length && { reason: 'no approved population analytic for this item' }),
  };
}

// A package capability that reads an item's rules against one record's observations.
const takesRules = (manifest) => canonical(Object.keys(manifest.inputs).sort()) === canonical(['observations', 'rules']);

// The item on one patient: its coded fields filled from the record, and its patient analytics.
async function runOnPatient(pool, { datasetId, role, itemId, patientId, userId, services = {}, runner, root }) {
  const item = await findItem(pool, { datasetId, role, itemId });
  const snapshot = await adapter.snapshot(pool, datasetId);
  const record = await patient.patientRecord(pool, datasetId, patientId);
  const row = await patient.itemRowOf(pool, item);
  const fields = await patient.fillFields(pool, row.id, record);
  const results = [];
  const skipped = [];
  let load = null;
  for (const cap of item.capabilities) {
    const skip = (reason) => skipped.push({ capability: cap.capability, reason });
    const { manifest } = await capabilityRow(pool, cap);
    const ask = { capabilityId: cap.capability, version: cap.version, userId,
      scope: { snapshot, content: contentOf(item) } };
    if (cap.app === 'case') {
      const service = services.case;
      if (!service) { skip('no connection to its app'); continue; }
      load = load || await verifyLoad(pool, service.conn, datasetId);
      const run = await execute(pool, { ...ask, service,
        inputs: { batchId: load.batch, patientId, mode: service.modes(manifest)[0] } });
      results.push({ analytic: cap.operation, ...run });
    } else if (cap.app === 'package') {
      if (!runner || !takesRules(manifest)) { skip('cannot be fed from a record'); continue; }
      const run = await execute(pool, { ...ask, runner, root,
        inputs: { rules: row.body, observations: patient.observationsOf(record) } });
      results.push({ analytic: cap.capability, ...run });
    } else skip('runs on a population, not one patient');
  }
  return {
    scope: 'patient', patientLevel: true, label: 'dataset finding', patientId, item: contentOf(item),
    status: item.status, gaps: item.gaps, fields, results, skipped,
  };
}

module.exports = { runOnPatient, runOnPopulation, findItem, contentOf, capabilityRow };
