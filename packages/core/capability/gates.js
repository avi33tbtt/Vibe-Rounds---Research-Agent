const registry = require('./registry');
const { checkSchema } = require('./schema');
const { readPackage } = require('./package');

async function integrityProblems(manifest, root, service) {
  if (manifest.integration === 'service') {
    if (!service) return ['service integrity needs a connection to the app'];
    return service.integrityProblems(manifest).catch((err) => [err.message]);
  }
  const errors = [];
  if (!/^[0-9a-f]{40}$/.test(manifest.source.commit)) errors.push('source.commit must be a full commit id');
  if (!(manifest.binding.files || []).includes(manifest.binding.entry)) errors.push('binding.entry must be a listed file');
  try {
    if (readPackage(root, manifest).sha256 !== manifest.integrity.sha256) errors.push('checksum does not match');
  } catch (err) { errors.push(err.message); }
  return errors;
}

async function compatibilityProblems(manifest, service) {
  const errors = [];
  for (const side of ['inputs', 'outputs']) {
    const ports = Object.entries(manifest[side]);
    if (!ports.length) errors.push(`${side}: none declared`);
    for (const [name, schema] of ports) errors.push(...checkSchema(schema, `${side}.${name}`));
  }
  if (manifest.requires.runtime !== 'node>=22') errors.push('runtime must be node>=22');
  if (manifest.requires.data.length || manifest.requires.content.length) errors.push('data or content needs cannot be met yet');
  if (manifest.dependencies.length) errors.push('dependencies are not supported yet');
  if (manifest.integration === 'service') {
    if (!service) errors.push('needs a connection to the app');
    else errors.push(...await service.compatibilityProblems(manifest).catch((err) => [err.message]));
  } else if (manifest.permissions.network.length) errors.push('a package gets no network');
  return errors;
}

async function record(db, pk, gate, errors) {
  await db.query('INSERT INTO capability_gate (capability_pk, gate, passed, detail) VALUES ($1,$2,$3,$4)',
    [pk, gate, !errors.length, errors.join('; ').slice(0, 2000)]);
  return { gate, passed: !errors.length, errors };
}

async function runStaticGates(db, pk, { root, service }) {
  const { manifest } = await registry.describe(db, pk);
  return [
    await record(db, pk, 'integrity', await integrityProblems(manifest, root, service)),
    await record(db, pk, 'compatibility', await compatibilityProblems(manifest, service)),
  ];
}

module.exports = { runStaticGates, record };
