// Writes a manifest and pinned fixtures for app analytics, by running them on the fixture dataset in the
// running apps. The pins record what the app does now: review them before approving a capability.
//   DATABASE_URL, VRR_<APP>_*, VRR_IMPORT_PASSWORD; node scripts/service-manifests.js cohort case
const fs = require('node:fs');
const path = require('node:path');
const { createPool } = require('../db/pool');
const { migrate } = require('../db/migrate');
const { fromEnv } = require('../connectors/base');
const { APPS, fixtureDataset, buildHash } = require('../connectors/service');
const { ANALYTICS } = require('../connectors/cohort');
const { sha256 } = require('../packages/core/canonical');

const ROOT = path.join(__dirname, '..');
const DATASET = { patients: 60, seed: 20261225 };
const SOURCES = {
  cohort: ['viberounds_cohort', 'avi33tbtt/VibeRounds-Clinical-Analytics-App', 'be88acbadd50f2dbeff726b2776755c30015a2cf'],
  case: ['viberounds_case', 'avi33tbtt/VibeRounds-Case-Based-Clinical-Analytics-App', '97083aa1fb67eaf8857e5ece1f7a9de114c31174'],
};
const t = (type) => ({ type });
const PORTS = {
  cohort: {
    inputs: { batchId: t('string'), cohortId: t('integer'), mode: t('string') },
    outputs: { analytic: t('string'), mode: t('string'), batchId: t('string'), cohortId: t('integer'),
      asOf: t(['string', 'null']), patients: t(['integer', 'string']), sections: t('array') },
  },
  case: {
    inputs: { batchId: t('string'), patientId: t('string'), mode: t('string') },
    outputs: { patientLevel: t('boolean'), analytic: t('string'), mode: t('string'), batchId: t('string'),
      patientId: t('string'), asOf: t(['string', 'null']), sections: t('array') },
  },
};

async function write(pool, name) {
  const conn = fromEnv(name);
  const app = APPS[name];
  const { fingerprint } = await conn.buildIdentity();
  const load = await fixtureDataset(pool, conn, DATASET, process.env.VRR_IMPORT_PASSWORD);
  const { analytics } = await conn.request('GET', app.catalog);
  for (const a of analytics.filter((x) => (name === 'cohort' ? Object.hasOwn(ANALYTICS, x.id) : true))) {
    const id = `${name}_${a.id.replace(/-/g, '_')}`;
    const dir = `capabilities/service/${id}`;
    const modes = ['v2', 'v4'].filter((m) => !a.modes || a.modes.includes(m));
    const cases = [];
    for (const mode of modes) {
      const given = { mode, ...(name === 'case' && { patientId: `syn-${DATASET.seed}-1` }) };
      try {
        const out = await app.run(conn, a.id, { ...given, batchId: load.batch, ...(load.cohortId && { cohortId: load.cohortId }) });
        cases.push({ inputs: given, expected: sha256(app.pinned(out)) });
      } catch (err) { console.log(`${id} ${mode}: left out: ${err.message}`); }
    }
    if (!cases.length) continue;
    const text = `${JSON.stringify({ dataset: DATASET, cases }, null, 2)}\n`;
    const [sourceApp, repo, commit] = SOURCES[name];
    const manifest = {
      format: 'vrr-capability/1', capability_id: id, name: a.name || a.title || a.id, category: `${name}_analytics`,
      source: { app: sourceApp, repo, commit }, version: '1.0.0', integration: 'service',
      binding: { connector: name, operation: a.id, files: [`${dir}/fixtures.json`] },
      ...PORTS[name], requires: { data: [], content: [], runtime: 'node>=22' }, dependencies: [],
      integrity: { sha256: buildHash(fingerprint, text) },
      permissions: { data: 'read', network: [name], patient_level_output: name === 'case' },
      execution_mode: 'deterministic',
    };
    fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
    fs.writeFileSync(path.join(ROOT, dir, 'fixtures.json'), text);
    fs.writeFileSync(path.join(ROOT, dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`${id}: ${cases.length} fixtures`);
  }
}

(async () => {
  const pool = createPool();
  await migrate(pool);
  for (const name of process.argv.slice(2)) await write(pool, name);
  await pool.end();
})().catch((err) => { console.error(err.message); process.exit(1); });
