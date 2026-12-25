const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const manifest = require('../capabilities/rules/manifest.json');
const { approve } = require('../packages/core/capability/permission');
const { execute } = require('../packages/core/capability/execute');
const { sandboxRunner } = require('../packages/core/runtime/sandbox');
const { createUser } = require('../apps/api/auth');
const { checkedCapability } = require('./helpers/capability');
const { freshDb } = require('./helpers/db');

const root = path.join(__dirname, '..');
const UNITS = 'http://hl7.org/fhir/StructureDefinition/elementdefinition-allowedUnits';

test('rules pass the gates, run in the sandbox and report what they cannot evaluate', async (t) => {
  const pool = await freshDb(t);
  const { id: userId } = await createUser(pool, { username: 'adm', role: 'admin', password: 'correct-horse-1' });
  const pk = await checkedCapability(pool, root, manifest, { runner: sandboxRunner, userId });
  await approve(pool, pk, { userId, scope: { data: 'read', network: [] } });

  const rule = (id, expression) => ({ id, condition: [{ expression: { expression } }], input: [{
    codeFilter: [{ path: 'code', code: [{ system: 'urn:t', code: 'y' }] }],
    extension: [{ url: UNITS, valueCodeableConcept: { coding: [{ code: '%' }] } }] }] });
  const rules = { id: 'r', status: 'draft', action: [rule('a', '%resource.value.ofType(Quantity).value >= 9'),
    rule('b', 'process.exit(1)')] };
  const run = (observations) => execute(pool, { capabilityId: manifest.capability_id, version: manifest.version,
    inputs: { rules, observations }, scope: { snapshot: 'test' }, userId, root, runner: sandboxRunner });
  const obs = { system: 'urn:t', code: 'y', unit: '%', value: 9, date: '2026-01-01' };

  const ok = await run([obs]);
  assert.deepStrictEqual(ok.outputs.results.map((r) => r.status), ['met', 'not_evaluated']);
  assert.strictEqual(ok.outputs.reviewStatus, 'draft');
  assert.strictEqual(ok.quality.patientLevel, true);
  assert.strictEqual((await run([{ ...obs, unit: 'mmol/mol' }])).outputs.results[0].reason, 'unit not allowed');
  assert.strictEqual((await run([])).outputs.results[0].status, 'no_record');
});
