const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { connect } = require('../connectors/base');
const { serviceBinding, buildHash } = require('../connectors/service');
const registry = require('../packages/core/capability/registry');
const { runStaticGates } = require('../packages/core/capability/gates');
const { runValidationGate } = require('../packages/core/capability/validation');
const { approve } = require('../packages/core/capability/permission');
const { execute } = require('../packages/core/capability/execute');
const { sha256 } = require('../packages/core/canonical');
const { createUser } = require('../apps/api/auth');
const { freshDb } = require('./helpers/db');
const { fakeApp } = require('./helpers/app');
const { fakeCohort } = require('./helpers/cohort');
const real = require('../capabilities/service/cohort_condition_prevalence/manifest.json');

test('every committed service manifest lists the fixtures it pins', () => {
  const dir = path.join(__dirname, '..', 'capabilities/service');
  for (const d of fs.readdirSync(dir)) {
    const m = require(path.join(dir, d, 'manifest.json'));
    assert.deepStrictEqual(m.binding.files, [`capabilities/service/${d}/fixtures.json`]);
    assert.ok(require(path.join(dir, d, 'fixtures.json')).cases.length);
  }
});

test('an app analytic passes the gates, runs, and is refused once the app changes', async (t) => {
  const pool = await freshDb(t);
  const state = fakeCohort();
  const offered = [{ id: 'condition_prevalence' }];
  state.routes['GET /api/analytics/catalog'] = () => [200, { analytics: offered }];
  const app = await fakeApp(t, state.routes);
  const conn = connect('cohort', app.options);

  // Pin what the stand-in gives, as the manifest script does for a real app.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vrr-svc-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'capabilities/service/cohort_condition_prevalence');
  fs.mkdirSync(dir, { recursive: true });
  const service = serviceBinding(conn, { root, importPassword: 'import-password' });
  const write = (expected) => {
    const text = JSON.stringify({ dataset: { patients: 10, seed: 1 }, cases: [{ inputs: { mode: 'v2' }, expected }] });
    fs.writeFileSync(path.join(dir, 'fixtures.json'), text);
    return text;
  };
  const admin = (await createUser(pool, { username: 'admin', role: 'admin', password: 'correct-horse-1' })).id;
  const gates = async (expected, version) => {
    const fingerprint = (await conn.buildIdentity()).fingerprint;
    const manifest = { ...real, version, integrity: { sha256: buildHash(fingerprint, write(expected)) } };
    const { id } = await registry.index(pool, manifest);
    const fixed = await runStaticGates(pool, id, { root, service });
    assert.deepStrictEqual(fixed.flatMap((g) => g.errors), []);
    return { id, manifest, result: await runValidationGate(pool, id, { root, userId: admin, service }) };
  };

  const wrong = await gates(sha256('other'), '1.0.0');
  assert.deepStrictEqual(wrong.result.errors, ['fixture 0: unexpected output']);
  const load = (await pool.query('SELECT * FROM dataset_load')).rows[0];
  const cohortId = state.routes['GET /api/cohorts']()[1].cohorts.find((c) => c.population_scope === `batch:${load.batch}`).id;
  const inputs = { batchId: load.batch, cohortId, mode: 'v2' };
  const { patients, sections } = await service.run(real, inputs);
  const right = await gates(sha256({ patients, sections }), '1.0.1');
  assert.strictEqual(right.result.passed, true);
  await approve(pool, right.id, { userId: admin, scope: { data: 'read', network: ['cohort'] } });

  const go = () => execute(pool, { capabilityId: right.manifest.capability_id, version: '1.0.1', inputs,
    scope: { snapshot: 'x' }, userId: admin, service });
  assert.strictEqual((await go()).status, 'ok');
  offered.push({ id: 'something_new' });
  await assert.rejects(go(), /checksum does not match/);
});
