// Service capabilities (PLAN §5.3, §5.5): an app analytic taken through the same gates as a package.
// The build is the app's fingerprint plus the pinned fixtures. No app reports its commit, so a change in code
// that keeps the same analytics list shows only when the fixtures are run again.
const fs = require('node:fs');
const path = require('node:path');
const adapter = require('../packages/core/context/adapter');
const { generate } = require('../packages/core/context/synthetic');
const { canonical, sha256 } = require('../packages/core/canonical');
const { loadDataset, verifyLoad } = require('./load');
const cohort = require('./cohort');
const { runCaseAnalytic } = require('./case');

const APPS = {
  cohort: {
    supports: (op) => Object.hasOwn(cohort.ANALYTICS, op),
    catalog: '/api/analytics/catalog',
    run: (conn, analytic, inputs) => cohort.runAnalytic(conn, { analytic, ...inputs }),
    // What a fixture pins: not the ids or the date, which differ between installations.
    pinned: ({ patients, sections }) => ({ patients, sections }),
  },
  case: {
    supports: (op) => /^[a-z0-9-]+$/.test(op),
    catalog: '/api/case-analytics/catalog',
    run: (conn, analytic, inputs) => runCaseAnalytic(conn, { analytic, ...inputs }),
    pinned: ({ sections }) => ({ sections }),
  },
};

function fixturesText(root, manifest) {
  const [file, ...more] = manifest.binding.files || [];
  if (!file || more.length || !/^capabilities\/service\/[a-z0-9_]+\/fixtures\.json$/.test(file)) {
    throw new Error('a service capability lists one fixtures file under capabilities/service');
  }
  return fs.readFileSync(path.join(root, file), 'utf8');
}

const buildHash = (fingerprint, fixtures) => sha256({ fingerprint, fixtures });

// The fixture dataset is generated, imported once and loaded into the app, then verified there.
async function fixtureDataset(pool, conn, { patients, seed }, importPassword) {
  const name = `fixture_${seed}_${patients}`;
  let row = (await pool.query('SELECT id FROM dataset WHERE name = $1', [name])).rows[0];
  row = row || await adapter.importBundle(pool, name, generate({ patients, seed }));
  const loaded = await pool.query('SELECT 1 FROM dataset_load WHERE dataset_id = $1 AND app = $2', [row.id, conn.app]);
  if (!loaded.rowCount) await loadDataset(pool, conn, { datasetId: row.id, importPassword });
  return verifyLoad(pool, conn, row.id);
}

function serviceBinding(conn, { root, importPassword }) {
  const app = APPS[conn.app];
  const checksum = async (manifest) => buildHash((await conn.buildIdentity()).fingerprint, fixturesText(root, manifest));
  const run = (manifest, inputs) => app.run(conn, manifest.binding.operation, inputs);

  // The modes the fixtures validated; nothing is run in another.
  const modes = (manifest) => JSON.parse(fixturesText(root, manifest)).cases.map((c) => c.inputs.mode);

  async function integrityProblems(manifest) {
    if (manifest.binding.connector !== conn.app) return [`this connection is to ${conn.app}`];
    return (await checksum(manifest)) === manifest.integrity.sha256 ? [] : ['checksum does not match the app and fixtures'];
  }

  async function compatibilityProblems(manifest) {
    const { connector, operation } = manifest.binding;
    if (connector !== conn.app) return [`this connection is to ${conn.app}`];
    const errors = [];
    if (!app.supports(operation)) errors.push(`the connector does not support ${operation}`);
    const { analytics } = await conn.request('GET', app.catalog);
    if (!analytics.some((a) => a.id === operation)) errors.push(`the app does not offer ${operation}`);
    if (canonical(manifest.permissions.network) !== canonical([connector])) errors.push('network must name its app only');
    return errors;
  }

  // Each fixture runs twice against the running app and must give the pinned output both times.
  async function fixtureProblems(pool, manifest, check) {
    const { dataset, cases } = JSON.parse(fixturesText(root, manifest));
    if (!cases?.length) return ['no fixtures'];
    const load = await fixtureDataset(pool, conn, dataset, importPassword);
    const errors = [];
    for (const [i, f] of cases.entries()) {
      const inputs = { ...f.inputs, batchId: load.batch, ...(load.cohortId && { cohortId: load.cohortId }) };
      const [a, b] = [await run(manifest, inputs), await run(manifest, inputs)];
      if (sha256(app.pinned(a)) !== sha256(app.pinned(b))) errors.push(`fixture ${i}: not deterministic`);
      else if (sha256(app.pinned(a)) !== f.expected) errors.push(`fixture ${i}: unexpected output`);
      errors.push(...check(a, `fixture ${i} output`));
    }
    return errors;
  }

  return { app: conn.app, conn, checksum, run, modes, integrityProblems, compatibilityProblems, fixtureProblems };
}

module.exports = { serviceBinding, fixtureDataset, buildHash, APPS };
