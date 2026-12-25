// A project and a study made through the API by a signed-in caller.
async function studyFor(pool, call, title = 'A study') {
  const project = (await call('/projects', { name: `p ${title}` })).body;
  const made = (await call(`/projects/${project.id}/studies`, { title })).body;
  const userId = (await pool.query('SELECT created_by AS id FROM study WHERE id = $1', [made.id])).rows[0].id;
  return { studyId: made.id, userId };
}
module.exports = { studyFor };
