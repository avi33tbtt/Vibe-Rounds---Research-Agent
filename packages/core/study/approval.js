const { withTransaction } = require('../../../db/pool');
const { lockStudy, move } = require('./study');
const { hashProtocol } = require('./protocol');

// hash is what the approver reviewed, so a version cannot be swapped under them.
const approve = (pool, { versionId, hash, userId }) => withTransaction(pool, async (client) => {
  const v = (await client.query('SELECT study_id FROM protocol_version WHERE id = $1', [versionId])).rows[0];
  if (!v) throw new Error('no such version');
  const study = await lockStudy(client, v.study_id);
  if (study.state !== 'protocol-ready') throw new Error(`study is ${study.state}, not protocol-ready`);
  await client.query('INSERT INTO approval (version_id, hash, approved_by) VALUES ($1,$2,$3)', [versionId, hash, userId]);
  await move(client, study, 'approved', userId);
});

// The gate every execution must pass (R4). Returns the version to run.
async function assertRunnable(db, versionId) {
  const v = (await db.query(
    `SELECT v.*, a.hash AS approved_hash, s.state, latest_version(s.id) AS latest
     FROM protocol_version v JOIN study s ON s.id = v.study_id
     LEFT JOIN approval a ON a.version_id = v.id WHERE v.id = $1`, [versionId])).rows[0];
  if (!v) throw new Error('no such version');
  if (!v.approved_hash) throw new Error('cannot run: version is not approved');
  if (v.latest !== v.id) throw new Error('cannot run: protocol was edited after this version');
  if (hashProtocol(v.content) !== v.approved_hash) throw new Error('cannot run: content does not match approval');
  if (!['approved', 'running'].includes(v.state)) throw new Error(`cannot run: study is ${v.state}`);
  return v;
}

module.exports = { approve, assertRunnable };
