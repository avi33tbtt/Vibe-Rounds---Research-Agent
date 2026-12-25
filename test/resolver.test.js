const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { resolve } = require('../packages/core/context/resolver');
const { syncContent } = require('../connectors/marketplace/content');
const { readNeeds } = require('../packages/core/context/needs');
const { importBundle } = require('../packages/core/context/adapter');
const { generate } = require('../packages/core/context/synthetic');
const { approve } = require('../packages/core/capability/permission');
const { sandboxRunner } = require('../packages/core/runtime/sandbox');
const { createUser } = require('../apps/api/auth');
const { freshDb } = require('./helpers/db');
const { market } = require('./helpers/market');
const { checkedCapability } = require('./helpers/capability');
const manifest = require('../capabilities/rules/manifest.json');

const LOINC = 'http://loinc.org';
const rules = (...codes) => ({ resourceType: 'PlanDefinition', id: `r${codes.length}`, status: 'draft',
  action: codes.map((code) => ({ id: code, input: [{ codeFilter: [{ path: 'code', code: [{ system: LOINC, code }] }] }] })) });

test('ready, partial or blocked; an unapproved capability means blocked', async (t) => {
  const pool = await freshDb(t);
  const data = await importBundle(pool, 'syn', generate({ patients: 10 }));
  await syncContent(pool, market(t, {
    'fhir/a.json': ['form-rules', rules('4548-4')],
    'fhir/b.json': ['form-rules', rules('4548-4', '0000-0')],
    'fhir/c.json': ['template', { key: 'ckd', steps: [{ analytic: 'lab-trends' }] }],
    'fhir/d.json': ['wizard', {}],
  }).dir);
  await readNeeds(pool);
  const status = async () => (await resolve(pool, { datasetId: data.id })).map((r) => r.status);
  assert.deepStrictEqual(await status(), ['blocked', 'blocked', 'blocked', 'blocked']);

  const admin = (await createUser(pool, { username: 'admin', role: 'admin', password: 'correct-horse-1' })).id;
  const id = await checkedCapability(pool, path.join(__dirname, '..'), manifest, { userId: admin, runner: sandboxRunner });
  await approve(pool, id, { userId: admin, scope: { data: 'read', network: [] } });
  const out = await resolve(pool, { datasetId: data.id });
  assert.deepStrictEqual(out.map((r) => r.status), ['ready', 'partial', 'blocked', 'blocked']);
  assert.strictEqual(out[0].capabilities[0].checksum, manifest.integrity.sha256);
  assert.deepStrictEqual(out[1].gaps, [{ field: '0000-0', code: `${LOINC}|0000-0`, reason: 'not recorded in the dataset' }]);
  assert.match(out[2].gaps[0].reason, /no approved capability/);
});
