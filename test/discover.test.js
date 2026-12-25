const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { discover } = require('../connectors/marketplace/discover');
const { assertExecutable } = require('../packages/core/capability/permission');
const { freshDb } = require('./helpers/db');
const manifest = require('../capabilities/logrank/manifest.json');

function market(t, change = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrr-mkt-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const rel = 'fhir/capabilities/logrank_two_group.json';
  const body = Buffer.from(JSON.stringify(manifest));
  fs.mkdirSync(path.join(dir, 'fhir/capabilities'), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), body);
  const entry = { path: rel, role: 'capability', bytes: body.length, sha256: createHash('sha256').update(body).digest('hex'), ...change };
  fs.writeFileSync(path.join(dir, 'fhir/manifest.json'),
    JSON.stringify({ format: 'vibe-market-fhir/1', files: [entry, { path: 'fhir/x.json', role: 'template' }] }));
  return dir;
}

const count = async (pool) => (await pool.query('SELECT count(*)::int AS n FROM capability')).rows[0].n;

test('discovery records as discovered only, once, and grants nothing', async (t) => {
  const pool = await freshDb(t);
  const dir = market(t);
  const [row] = await discover(pool, dir);
  assert.strictEqual(row.status, 'discovered');
  await discover(pool, dir);
  assert.strictEqual(await count(pool), 1);
  await assert.rejects(assertExecutable(pool, manifest.capability_id, manifest.version));
});

test('a bad checksum, length or path registers nothing', async (t) => {
  const pool = await freshDb(t);
  await assert.rejects(discover(pool, market(t, { sha256: '0'.repeat(64) })), /checksum/);
  await assert.rejects(discover(pool, market(t, { bytes: 3 })), /checksum/);
  await assert.rejects(discover(pool, market(t, { path: 'fhir/capabilities/../../x.json' })), /unsafe path/);
  assert.strictEqual(await count(pool), 0);
});
