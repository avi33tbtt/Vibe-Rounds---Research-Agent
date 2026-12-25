const { withTransaction } = require('../../../db/pool');

async function createProject(db, { name, userId }) {
  const r = await db.query('INSERT INTO project (name, created_by) VALUES ($1,$2) RETURNING *', [name, userId]);
  return r.rows[0];
}

async function createStudy(db, { projectId, title, userId }) {
  const r = await db.query(
    'INSERT INTO study (project_id, title, created_by) VALUES ($1,$2,$3) RETURNING *', [projectId, title, userId]);
  return r.rows[0];
}

// Call inside a transaction; holds the study row until it ends.
async function lockStudy(client, studyId) {
  const r = await client.query('SELECT * FROM study WHERE id = $1 FOR UPDATE', [studyId]);
  if (!r.rows[0]) throw new Error('no such study');
  return r.rows[0];
}

// The database trigger decides whether the move is legal.
async function move(client, study, to, userId) {
  await client.query('UPDATE study SET state = $2 WHERE id = $1', [study.id, to]);
  await client.query('INSERT INTO study_event (study_id, from_state, to_state, user_id) VALUES ($1,$2,$3,$4)',
    [study.id, study.state, to, userId]);
  return { ...study, state: to };
}

const transition = (pool, { studyId, to, userId }) => withTransaction(pool, async (client) => {
  const study = await lockStudy(client, studyId);
  if (study.state === to) throw new Error(`illegal transition ${to} -> ${to}`);
  return move(client, study, to, userId);
});

module.exports = { createProject, createStudy, lockStudy, move, transition };
