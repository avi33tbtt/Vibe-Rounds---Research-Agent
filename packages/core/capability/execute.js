// The one way to run a capability (PLAN §5.4).
const { assertExecutable } = require('./permission');
const { readPackage } = require('./package');
const { contract } = require('./validation');
const { validate } = require('./schema');
const { canonical, sha256 } = require('../canonical');

const LIMITS = { inputBytes: 1_000_000, outputBytes: 1_000_000, timeoutMs: 10_000 };

const size = (v) => Buffer.byteLength(canonical(v));

// Refusals before the code runs throw. Anything that goes wrong while running is recorded and returned.
async function execute(db, { capabilityId, version, inputs, scope, userId, root, runner, service, limits = {} }) {
  const max = { ...LIMITS, ...limits };
  const cap = await assertExecutable(db, capabilityId, version);
  if (!scope?.snapshot) throw new Error('scope.snapshot (the data used) is required');
  const remote = cap.manifest.integration === 'service';
  if (remote && !service) throw new Error('cannot execute: needs a connection to the app');
  const pkg = remote ? { sha256: await service.checksum(cap.manifest) } : readPackage(root, cap.manifest);
  if (pkg.sha256 !== cap.sha256) throw new Error('cannot execute: checksum does not match the approved build');
  if (size(inputs) > max.inputBytes) throw new Error('inputs are too large');
  const problems = validate(contract(cap.manifest.inputs), inputs, 'inputs');
  if (problems.length) throw new Error(problems.join('; '));

  const started = Date.now();
  let outputs = null;
  let error = null;
  try {
    const out = remote ? await service.run(cap.manifest, inputs)
      : await runner({ manifest: cap.manifest, sources: pkg.sources }, inputs, max);
    if (size(out) > max.outputBytes) throw new Error('outputs are too large');
    const wrong = validate(contract(cap.manifest.outputs), out, 'outputs');
    if (wrong.length) throw new Error(wrong.join('; '));
    outputs = out;
  } catch (err) { error = err.message.slice(0, 1000); }

  const status = error ? 'failed' : 'ok';
  const provenance = {
    capability: capabilityId, version, checksum: cap.sha256, inputHash: sha256(inputs), snapshot: scope.snapshot,
    ...(scope.content && { content: scope.content }),
    startedAt: new Date(started).toISOString(), durationMs: Date.now() - started,
    outputHash: outputs && sha256(outputs),
  };
  await db.query(
    'INSERT INTO capability_execution (capability_pk, user_id, status, provenance, error) VALUES ($1,$2,$3,$4,$5)',
    [cap.id, userId, status, JSON.stringify(provenance), error]);
  const quality = { patientLevel: cap.manifest.permissions.patient_level_output };
  return { status, outputs, quality, provenance, ...(error && { error }) };
}

module.exports = { execute, LIMITS };
