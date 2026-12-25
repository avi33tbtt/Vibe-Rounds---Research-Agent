const { withTransaction } = require('../../../db/pool');
const { lockStudy, move } = require('./study');
const { assertRunnable } = require('./approval');

const startRun = (pool, { versionId, userId }) => withTransaction(pool, async (client) => {
  const v = (await client.query('SELECT study_id FROM protocol_version WHERE id = $1', [versionId])).rows[0];
  if (!v) throw new Error('no such version');
  const study = await lockStudy(client, v.study_id);
  await assertRunnable(client, versionId);
  const run = (await client.query('INSERT INTO run (version_id, started_by) VALUES ($1,$2) RETURNING *',
    [versionId, userId])).rows[0];
  if (study.state === 'approved') await move(client, study, 'running', userId);
  return run;
});

const insert = async (db, table, row) => {
  const cols = Object.keys(row);
  const r = await db.query(
    `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((c, i) => `$${i + 1}`).join(',')}) RETURNING *`,
    Object.values(row));
  return r.rows[0];
};

const addStep = (db, { runId, name, status, detail }) =>
  insert(db, 'step', { run_id: runId, name, status, detail: detail ? JSON.stringify(detail) : null });
const addDecision = (db, { runId, actorKind, actor, text }) =>
  insert(db, 'decision', { run_id: runId, actor_kind: actorKind, actor, text });
const addDeviation = (db, { runId, reason, newVersionId }) =>
  insert(db, 'deviation', { run_id: runId, reason, new_version_id: newVersionId ?? null });

module.exports = { startRun, addStep, addDecision, addDeviation };
