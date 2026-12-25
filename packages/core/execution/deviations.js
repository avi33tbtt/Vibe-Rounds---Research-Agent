// Deviations from the approved protocol (R5). A change during execution is a new version with its reason: the run
// pauses, and carries on only as a new run of that version once a user has approved it. Never silent.
const { addStep, addDeviation } = require('../study/run');
const { addVersion } = require('../study/protocol');
const { canonical } = require('../canonical');

// The changes R5 names. Every new version needs approval (R4); these are pointed out to the approver.
const MATERIAL = ['population', 'exposures', 'outcomes', 'eligibility', 'analysisPlan', 'cohort', 'thresholds',
  'analyses', 'sensitivity'];

function changedFields(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((k) => canonical(before[k] ?? null) !== canonical(after[k] ?? null)).sort();
}

// Records the deviation once and marks the run paused.
async function pauseRun(db, runId) {
  const row = (await db.query(
    `SELECT old.content AS before, new.id AS "versionId", new.content AS after, new.reason
     FROM run r JOIN protocol_version old ON old.id = r.version_id
     JOIN protocol_version new ON new.id = latest_version(old.study_id) WHERE r.id = $1`, [runId])).rows[0];
  const changed = changedFields(row.before, row.after);
  const detail = { newVersionId: row.versionId, changed, material: changed.filter((k) => MATERIAL.includes(k)),
    reason: row.reason };
  const seen = await db.query('SELECT 1 FROM deviation WHERE run_id = $1 AND new_version_id = $2', [runId, row.versionId]);
  if (!seen.rowCount) {
    await addDeviation(db, { runId, newVersionId: row.versionId,
      reason: `${row.reason} (changed: ${changed.join(', ') || 'nothing'})` });
    await addStep(db, { runId, name: 'run', status: 'paused', detail });
  }
  return detail;
}

// Changes the protocol while a run is open.
async function deviate(pool, { runId, content, reason, userId }) {
  const run = (await pool.query(
    'SELECT v.study_id, v.id, latest_version(v.study_id) AS latest FROM run r JOIN protocol_version v ON v.id = r.version_id WHERE r.id = $1',
    [runId])).rows[0];
  if (!run) throw new Error('no such run');
  if (!String(reason || '').trim()) throw new Error('a deviation needs a reason');
  await addVersion(pool, { studyId: run.study_id, content, reason, userId });
  return pauseRun(pool, runId);
}

const deviations = async (db, runId) => (await db.query(
  `SELECT d.id, d.reason, d.new_version_id AS "newVersionId", d.at, v.version,
          a.version_id IS NOT NULL AS approved
   FROM deviation d LEFT JOIN protocol_version v ON v.id = d.new_version_id
   LEFT JOIN approval a ON a.version_id = d.new_version_id WHERE d.run_id = $1 ORDER BY d.id`, [runId])).rows;

module.exports = { deviate, pauseRun, deviations, changedFields, MATERIAL };
