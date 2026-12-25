const { withTransaction } = require('../../../db/pool');
const registry = require('./registry');
const { canonical } = require('../canonical');

const decide = (client, pk, decision, userId, { scope, reason }) => client.query(
  'INSERT INTO capability_decision (capability_pk, decision, user_id, scope, reason) VALUES ($1,$2,$3,$4,$5)',
  [pk, decision, userId, scope ? JSON.stringify(scope) : null, reason || null]);

// The admin states the data and network scope; it must be exactly what the manifest asks for.
const approve = (pool, pk, { userId, scope }) => withTransaction(pool, async (client) => {
  const { manifest, status } = await registry.describe(client, pk);
  if (status !== 'checked') throw new Error(`capability is ${status}, not checked`);
  const asked = { data: manifest.permissions.data, network: manifest.permissions.network };
  if (canonical(scope) !== canonical(asked)) throw new Error('scope does not match the manifest');
  await decide(client, pk, 'approve', userId, { scope });
  await registry.setStatus(client, pk, 'approved');
  await registry.setStatus(client, pk, 'executable');
});

const revoke = (pool, pk, { userId, reason }) => withTransaction(pool, async (client) => {
  await decide(client, pk, 'revoke', userId, { reason });
  await registry.setStatus(client, pk, 'revoked');
});

// The one executable build of id@version. Anything else is refused (R1).
async function assertExecutable(db, capabilityId, version) {
  const r = await db.query(
    "SELECT * FROM capability WHERE capability_id = $1 AND version = $2 AND status = 'executable' ORDER BY id DESC LIMIT 1",
    [capabilityId, version]);
  if (!r.rows[0]) throw new Error(`cannot execute: ${capabilityId}@${version} is not approved`);
  return r.rows[0];
}

module.exports = { approve, revoke, assertExecutable };
