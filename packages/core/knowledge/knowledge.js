const { withTransaction } = require('../../../db/pool');

async function addReference(db, { studyId, pmid, doi, title, query, retrievedOn }) {
  const r = await db.query(
    'INSERT INTO reference (study_id, pmid, doi, title, query, retrieved_on) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [studyId, pmid || null, doi || null, title, query, retrievedOn]);
  return r.rows[0];
}

async function addHypothesis(db, { studyId, text, userId }) {
  const r = await db.query('INSERT INTO hypothesis (study_id, text, created_by) VALUES ($1,$2,$3) RETURNING *',
    [studyId, text, userId]);
  return r.rows[0];
}

const setHypothesisStatus = (db, { id, status }) =>
  db.query('UPDATE hypothesis SET status = $2 WHERE id = $1', [id, status]);

// sources: [{ referenceId, passage }]
const addClaim = (pool, { studyId, label, text, sources = [] }) => withTransaction(pool, async (client) => {
  const claim = (await client.query('INSERT INTO claim (study_id, label, text) VALUES ($1,$2,$3) RETURNING *',
    [studyId, label, text])).rows[0];
  for (const s of sources) {
    await client.query('INSERT INTO claim_source (claim_id, reference_id, passage) VALUES ($1,$2,$3)',
      [claim.id, s.referenceId, s.passage]);
  }
  return claim;
});

module.exports = { addReference, addHypothesis, setHypothesisStatus, addClaim };
