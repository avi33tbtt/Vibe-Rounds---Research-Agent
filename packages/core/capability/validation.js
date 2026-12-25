// Golden fixtures: each must give the expected output twice, identically.
// Validation runs the code, so an admin has to ask for it and the runner must be the sandbox.
const registry = require('./registry');
const { record } = require('./gates');
const { readPackage } = require('./package');
const { validate } = require('./schema');
const { canonical } = require('../canonical');

const contract = (ports) => ({ type: 'object', properties: ports, required: Object.keys(ports), additionalProperties: false });

async function fixtureProblems(manifest, root, runner) {
  const pkg = readPackage(root, manifest);
  if (pkg.sha256 !== manifest.integrity.sha256) return ['checksum does not match'];
  const file = manifest.binding.files.find((f) => f.endsWith('/fixtures.json'));
  const fixtures = file ? JSON.parse(pkg.sources[file]) : [];
  if (!Array.isArray(fixtures) || !fixtures.length) return ['no fixtures'];
  const errors = [];
  for (const [i, f] of fixtures.entries()) {
    const run = () => runner({ manifest, sources: pkg.sources }, f.inputs);
    const [a, b] = [await run(), await run()];
    if (canonical(a) !== canonical(b)) errors.push(`fixture ${i}: not deterministic`);
    else if (canonical(a) !== canonical(f.expected)) errors.push(`fixture ${i}: unexpected output`);
    errors.push(...validate(contract(manifest.outputs), a, `fixture ${i} output`));
  }
  return errors;
}

async function serviceProblems(db, manifest, service) {
  if (!service) return ['needs a connection to the app'];
  if ((await service.checksum(manifest)) !== manifest.integrity.sha256) return ['checksum does not match'];
  return service.fixtureProblems(db, manifest, (out, at) => validate(contract(manifest.outputs), out, at));
}

async function runValidationGate(db, pk, { root, runner, userId, service }) {
  const admin = await db.query("SELECT 1 FROM app_user WHERE id = $1 AND role = 'admin' AND NOT disabled", [userId]);
  if (!admin.rowCount) throw new Error('only an admin can run validation');
  const { manifest, status } = await registry.describe(db, pk);
  const ready = (await db.query("SELECT gate_passed($1,'integrity') AND gate_passed($1,'compatibility') AS ok", [pk])).rows[0].ok;
  if (!ready) throw new Error('integrity and compatibility must pass first');
  let errors;
  try {
    errors = manifest.integration === 'service' ? await serviceProblems(db, manifest, service)
      : await fixtureProblems(manifest, root, runner);
  } catch (err) { errors = [err.message]; }
  const result = await record(db, pk, 'validation', errors);
  if (result.passed && status === 'discovered') await registry.setStatus(db, pk, 'checked');
  return result;
}

module.exports = { runValidationGate, contract };
