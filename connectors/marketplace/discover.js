// Discovery (PLAN §5.1): read capability manifests from the Marketplace, verify them, record them as `discovered`.
// It grants nothing and fetches no code. Any bad file means nothing from that read is used.
const registry = require('../../packages/core/capability/registry');
const { validateManifest } = require('../../packages/core/capability/manifest');
const { reader, listFiles, readVerified } = require('./read');

const SAFE_PATH = /^fhir\/capabilities\/[a-z0-9_]+\.json$/;

async function readCapabilities(source) {
  const read = reader(source);
  const found = [];
  for (const f of (await listFiles(read)).filter((x) => x.role === 'capability')) {
    if (!SAFE_PATH.test(f.path)) throw new Error(`unsafe path: ${f.path}`);
    const manifest = JSON.parse(await readVerified(read, f));
    const errors = validateManifest(manifest);
    if (errors.length) throw new Error(`${f.path}: ${errors.join('; ')}`);
    found.push(manifest);
  }
  return found;
}

async function discover(db, source) {
  const rows = [];
  for (const manifest of await readCapabilities(source)) {
    const { id, capability_id: capabilityId, version, status } = await registry.index(db, manifest);
    rows.push({ id, capabilityId, version, status });
  }
  return rows;
}

module.exports = { discover, readCapabilities };
