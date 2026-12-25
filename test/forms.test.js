const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { syncForms } = require('../connectors/marketplace/forms');
const { getItem, searchItems } = require('../packages/core/context/forms');
const { freshDb } = require('./helpers/db');

function market(t, form, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrr-forms-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const rel = 'fhir/forms/demo/questionnaire.json';
  const body = Buffer.from(JSON.stringify(form));
  fs.mkdirSync(path.join(dir, 'fhir/forms/demo'), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), body);
  const entry = { path: rel, role: 'form', bytes: body.length, sha256: createHash('sha256').update(body).digest('hex'), ...extra };
  fs.writeFileSync(path.join(dir, 'fhir/manifest.json'), JSON.stringify({ format: 'vibe-market-fhir/1', files: [entry] }));
  return dir;
}

const form = { id: 'demo', version: '1', title: 'Demo form', status: 'draft',
  item: [{ linkId: 'a', code: [{ system: 'http://loinc.org', code: '4548-4' }] }] };

test('a verified form is stored with its codes, once, and stays a draft', async (t) => {
  const pool = await freshDb(t);
  const dir = market(t, form);
  assert.deepStrictEqual(await syncForms(pool, dir), { added: 1, total: 1 });
  assert.deepStrictEqual(await syncForms(pool, dir), { added: 0, total: 1 });
  const item = await getItem(pool, 'demo@1');
  assert.strictEqual(item.status, 'draft');
  assert.deepStrictEqual((await searchItems(pool, '4548-4')).map((i) => i.itemId), ['demo']);
});

test('bad checksums, unsafe paths and silent changes are refused', async (t) => {
  const pool = await freshDb(t);
  await assert.rejects(syncForms(pool, market(t, form, { sha256: '0'.repeat(64) })), /checksum/);
  await assert.rejects(syncForms(pool, market(t, form, { path: 'fhir/forms/../../x.json' })), /unsafe path/);
  await syncForms(pool, market(t, form));
  await assert.rejects(syncForms(pool, market(t, { ...form, title: 'other' })), /without a new version/);
});
