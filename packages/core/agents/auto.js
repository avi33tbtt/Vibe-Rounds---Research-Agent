// The autonomous run (PLAN §7): from an approved protocol to the dossier. The next stage is read from the
// stored records each time, so a paused or interrupted run carries on where it was. It never approves (R4),
// and waits whenever the latest version is not approved (R5).
const path = require('node:path');
const { executeStudy } = require('./execution');
const { reviewStatistics } = require('./statistics');
const { reviewEvidence, reportOf } = require('./evidence');
const { reviewDiscovery } = require('./explore');
const { completeStudy } = require('../study/dossier');
const { executeRun, continueRun, cancelRun, runLog } = require('../execution/executor');
const { sandboxRunner } = require('../runtime/sandbox');

const ROOT = path.join(__dirname, '../../..');
const REVIEWS = { statistics: reviewStatistics, evidence: reviewEvidence, discovery: reviewDiscovery };
const ENDS = { pause: 'paused', stop: 'stopped', takeover: 'handed_over' };
const MAX_STAGES = 12;

const record = (db, { studyId, userId }, kind, detail) => db.query(
  'INSERT INTO auto_event (study_id, kind, detail, user_id) VALUES ($1,$2,$3,$4)',
  [studyId, kind, detail ? JSON.stringify(detail) : null, userId]);

// What the user has asked since this run started; stop outranks the others.
async function asked(db, studyId) {
  const { rows } = await db.query(
    `SELECT kind FROM auto_event WHERE study_id = $1 AND kind IN ('pause','stop','takeover')
     AND id > coalesce((SELECT max(id) FROM auto_event WHERE study_id = $1 AND kind = 'started'), 0)`, [studyId]);
  return ['stop', 'takeover', 'pause'].find((k) => rows.some((r) => r.kind === k));
}

const latestRun = async (db, studyId) => {
  const row = (await db.query(
    'SELECT r.id FROM run r JOIN protocol_version v ON v.id = r.version_id WHERE v.study_id = $1 ORDER BY r.id DESC LIMIT 1',
    [studyId])).rows[0];
  return row && runLog(db, row.id);
};

async function nextStage(db, studyId) {
  const version = (await db.query(
    `SELECT v.id, a.version_id IS NOT NULL AS approved FROM protocol_version v
     LEFT JOIN approval a ON a.version_id = v.id WHERE v.id = latest_version($1)`, [studyId])).rows[0];
  if (!version?.approved) return { stage: 'approval' };
  const run = await latestRun(db, studyId);
  const current = run && run.versionId === version.id;
  if (run?.status === 'paused' && !current) return { stage: 'continue', runId: run.runId };
  if (!current || run.status === 'cancelled') return { stage: 'execute' };
  if (run.status !== 'succeeded') return { stage: 'resume', runId: run.runId };
  for (const kind of Object.keys(REVIEWS)) if (!await reportOf(db, run.runId, kind)) return { stage: kind, runId: run.runId };
  const { state } = (await db.query('SELECT state FROM study WHERE id = $1', [studyId])).rows[0];
  return state === 'complete' ? { stage: 'done', runId: run.runId } : { stage: 'dossier', runId: run.runId };
}

async function perform({ stage, runId }, o) {
  const { pool, model, studyId, userId, datasetId, runner, root } = o;
  const run = { pool, model, studyId, userId, runId };
  const execute = (id) => executeRun(pool, { runId: id, userId, runner, root });
  if (stage === 'execute') return executeStudy({ pool, model, studyId, userId, datasetId, runner, root });
  if (stage === 'resume') return execute(runId);
  if (stage === 'continue') return execute((await continueRun(pool, { runId, userId })).id);
  if (stage === 'dossier') return completeStudy(pool, { studyId, runId, userId });
  return REVIEWS[stage](run);
}

async function stages(o) {
  const { pool, studyId } = o;
  const end = async (kind, detail) => { await record(pool, o, kind, detail); return { status: kind, ...detail }; };
  for (let i = 0; i < MAX_STAGES; i += 1) {
    const request = await asked(pool, studyId);
    if (request) return end(ENDS[request]);
    const next = await nextStage(pool, studyId);
    if (next.stage === 'approval') return end('waiting', { for: 'approval of the latest protocol version' });
    if (next.stage === 'done') return end('finished', { runId: next.runId });
    await record(pool, o, 'stage', next);
    let out;
    try { out = await perform(next, o); } catch (err) {
      const after = await asked(pool, studyId);
      if (after === 'stop') return end('stopped');
      console.error(err);
      return end('failed', { stage: next.stage, reason: err.message.slice(0, 500) });
    }
    // A run that did not succeed is not retried on its own; one paused by a protocol change waits above.
    if (['failed', 'cancelled'].includes(out?.status) && !await asked(pool, studyId)) {
      return end('failed', { stage: next.stage, reason: out.reason || `the run ${out.status}` });
    }
  }
  return end('failed', { reason: 'too many stages' });
}

// One autonomous run per study at a time. Resolves when it ends, waits or is halted.
async function autoRun({ pool, model, studyId, userId, datasetId, runner = sandboxRunner, root = ROOT, onStart }) {
  const lock = await pool.connect();
  try {
    const got = (await lock.query("SELECT pg_try_advisory_lock(hashtext('auto'), $1) AS ok", [studyId])).rows[0].ok;
    if (!got) throw new Error('this study is already running on its own');
    try {
      // Stop also ends a stage in progress: no further model call is made.
      const guarded = { call: async (request) => {
        if (await asked(pool, studyId) === 'stop') throw new Error('stopped by the user');
        return model.call(request);
      } };
      const o = { pool, model: guarded, studyId, userId, datasetId, runner, root };
      await pool.query("UPDATE study SET mode = 'auto' WHERE id = $1", [studyId]);
      await record(pool, o, 'started', { datasetId });
      onStart?.();
      return await stages(o);
    } finally { await lock.query("SELECT pg_advisory_unlock(hashtext('auto'), $1)", [studyId]); }
  } finally { lock.release(); }
}

// kind: pause (hold at the next stage), stop (also cancel the open run), takeover (hand back to the user).
async function control(pool, { studyId, userId, kind }) {
  if (!Object.hasOwn(ENDS, kind)) throw new Error('choose pause, stop or takeover');
  await record(pool, { studyId, userId }, kind);
  if (kind === 'takeover') await pool.query("UPDATE study SET mode = 'human' WHERE id = $1", [studyId]);
  if (kind === 'stop') {
    const run = await latestRun(pool, studyId);
    if (run && !['succeeded', 'cancelled'].includes(run.status)) await cancelRun(pool, { runId: run.runId, userId });
  }
}

module.exports = { autoRun, control, nextStage };
