// Discovery (PLAN §5.1): read capability manifests from the Marketplace, verify them, record them as `discovered`.
// It grants nothing and fetches no code. Any bad file means nothing from that read is used.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const registry = require('../../packages/core/capability/registry');
const { validateManifest } = require('../../packages/core/capability/manifest');

const MAX_BYTES = 1_000_000;
const SAFE_PATH = /^fhir\/capabilities\/[a-z0-9_]+\.json$/;

// source: a local clone directory, or an http(s) base URL.
function reader(source) {
  if (/^https?:\/\//.test(source)) {
    return async (rel) => {
      const res = await fetch(new URL(rel, source.endsWith('/') ? source : `${source}/`), { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`${rel}: HTTP ${res.status}`);
      const body = Buffer.from(await res.arrayBuffer());
      if (body.length > MAX_BYTES) throw new Error(`${rel}: too large`);
      return body;
    };
  }
  const base = fs.realpathSync(source);
  return async (rel) => {
    const full = path.join(base, rel);
    if (fs.realpathSync(full) !== full) throw new Error(`${rel}: not a plain file`);
    if (fs.statSync(full).size > MAX_BYTES) throw new Error(`${rel}: too large`);
    return fs.readFileSync(full);
  };
}

async function readCapabilities(source) {
  const read = reader(source);
  const list = JSON.parse(await read('fhir/manifest.json'));
  if (list.format !== 'vibe-market-fhir/1' || !Array.isArray(list.files)) throw new Error('unknown Marketplace format');
  const found = [];
  for (const f of list.files.filter((x) => x.role === 'capability')) {
    if (!SAFE_PATH.test(f.path)) throw new Error(`unsafe path: ${f.path}`);
    const body = await read(f.path);
    if (body.length !== f.bytes || createHash('sha256').update(body).digest('hex') !== f.sha256) {
      throw new Error(`${f.path}: checksum does not match`);
    }
    const manifest = JSON.parse(body);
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
