const { validateManifest } = require('./manifest');

// Discovery only records a manifest. It grants nothing (PLAN §5.1).
async function index(db, manifest) {
  const errors = validateManifest(manifest);
  if (errors.length) throw new Error(`invalid manifest: ${errors.join('; ')}`);
  const key = [manifest.capability_id, manifest.version, manifest.integrity.sha256];
  await db.query(
    `INSERT INTO capability (capability_id, version, sha256, manifest) VALUES ($1,$2,$3,$4)
     ON CONFLICT (capability_id, version, sha256) DO NOTHING`, [...key, JSON.stringify(manifest)]);
  const r = await db.query('SELECT * FROM capability WHERE capability_id=$1 AND version=$2 AND sha256=$3', key);
  return r.rows[0];
}

async function describe(db, id) {
  const r = await db.query('SELECT * FROM capability WHERE id = $1', [id]);
  if (!r.rows[0]) throw new Error('no such capability');
  return r.rows[0];
}

const versions = async (db, capabilityId) => (await db.query(
  'SELECT id, version, sha256, status FROM capability WHERE capability_id = $1 ORDER BY id', [capabilityId])).rows;

const setStatus = (db, id, status) => db.query('UPDATE capability SET status = $2 WHERE id = $1', [id, status]);

module.exports = { index, describe, versions, setStatus };
