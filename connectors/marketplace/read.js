// Reads Marketplace files and checks each against the size and checksum its manifest states.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const MAX_BYTES = 1_000_000;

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

async function listFiles(read) {
  const list = JSON.parse(await read('fhir/manifest.json'));
  if (list.format !== 'vibe-market-fhir/1' || !Array.isArray(list.files)) throw new Error('unknown Marketplace format');
  return list.files;
}

async function readVerified(read, entry) {
  const body = await read(entry.path);
  if (body.length !== entry.bytes || createHash('sha256').update(body).digest('hex') !== entry.sha256) {
    throw new Error(`${entry.path}: checksum does not match`);
  }
  return body;
}

module.exports = { reader, listFiles, readVerified };
