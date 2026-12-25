// Runs an investigation plan (PLAN §7). Everything is logged as steps of the run, so a run can stop and carry
// on: a step that succeeded is not run again. No model is involved.
const { startRun, addStep } = require('../study/run');
const { assertRunnable } = require('../study/approval');
const { withTransaction } = require('../../../db/pool');
const { lockStudy, move } = require('../study/study');
const { assertExecutable } = require('../capability/permission');
const { execute } = require('../capability/execute');
const { snapshot } = require('../context/adapter');
const { cohortRows, cohortCounts, mask } = require('../feasibility/cohort');
const { sha256 } = require('../canonical');
const { FEEDS, analysable } = require('./feeds');
const { result } = require('./results');
const { pauseRun } = require('./deviations');
const { compile } = require('./compile');

const RUN = 'run'; // the step name that carries the run's own status

async function load(db, runId) {
  const run = (await db.query(
    'SELECT r.id, r.version_id, v.study_id, v.content FROM run r JOIN protocol_version v ON v.id = r.version_id WHERE r.id = $1',
    [runId])).rows[0];
  if (!run) throw new Error('no such run');
  const steps = (await db.query('SELECT name, status, detail, at FROM step WHERE run_id = $1 ORDER BY id', [runId])).rows;
  const own = steps.filter((s) => s.name === RUN);
  const planId = own[0]?.detail?.planId;
  const plan = planId && (await db.query('SELECT * FROM investigation_plan WHERE id = $1', [planId])).rows[0];
  if (!plan) throw new Error('the run has no plan');
  return { run, plan, steps, status: own.at(-1).status };
}

async function createRun(pool, { planId, userId }) {
  const plan = (await pool.query('SELECT * FROM investigation_plan WHERE id = $1', [planId])).rows[0];
  if (!plan) throw new Error('no such plan');
  const run = await startRun(pool, { versionId: plan.version_id, userId });
  await addStep(pool, { runId: run.id, name: RUN, status: 'started', detail: { planId, planHash: plan.hash, userId } });
  return run;
}

// One handler per step kind. Each returns what is safe to store: counts, hashes and masked outputs.
const KINDS = {
  async data({ db, plan }, step) {
    if (await snapshot(db, plan.dataset_id) !== step.snapshot) throw new Error('the data is not the data the plan was made on');
    return { snapshot: step.snapshot };
  },
  async cohort({ db, plan, run }) {
    const { followed } = await cohortRows(db, plan.dataset_id, run.content.cohort);
    const usable = analysable(followed);
    return { rowsHash: sha256(usable), analysed: mask(usable.length, followed.length) };
  },
  async describe({ db, plan, run }) {
    return cohortCounts(db, plan.dataset_id, run.content.cohort);
  },
  async result({ db, plan, run }, step) {
    return { label: 'dataset finding', data: await result(db, plan.dataset_id, run.content, step.result) };
  },
  async capability({ db, plan, run, userId, runner, root, done }, step) {
    const cap = await assertExecutable(db, step.capability, step.version);
    if (cap.sha256 !== step.checksum) throw new Error('the approved build of the capability has changed');
    const rows = analysable((await cohortRows(db, plan.dataset_id, run.content.cohort)).followed);
    if (sha256(rows) !== done.get('cohort').rowsHash) throw new Error('the cohort is not the one built earlier in this run');
    const out = await execute(db, { capabilityId: step.capability, version: step.version, userId, runner, root,
      inputs: FEEDS[step.feed](rows), scope: { snapshot: plan.snapshot_hash } });
    if (out.status !== 'ok') throw new Error(out.error);
    return { label: 'dataset finding', outputs: out.outputs, provenance: out.provenance };
  },
};

async function steps(pool, { runId, userId, runner, root }) {
  const { run, plan, steps: logged, status } = await load(pool, runId);
  if (status === 'succeeded' || status === 'cancelled') return { runId, status };
  const done = new Map(logged.filter((s) => s.status === 'succeeded' && s.name !== RUN).map((s) => [s.name, s.detail]));
  const failed = new Set(logged.filter((s) => s.status === 'failed').map((s) => s.name));
  const context = { db: pool, run, plan, userId, runner, root, done };
  const stop = async (name, err) => {
    const detail = { reason: err.message.slice(0, 500) };
    if (name) await addStep(pool, { runId, name, status: 'failed', detail });
    await addStep(pool, { runId, name: RUN, status: 'failed', detail });
    return { runId, status: 'failed', step: name, reason: detail.reason };
  };
  const edited = async (db) => (await db.query(
    'SELECT latest_version($1) <> $2 AS yes', [run.study_id, run.version_id])).rows[0].yes;
  const pause = async (db) => ({ runId, status: 'paused', ...await pauseRun(db, runId) });
  // The plan lists every step after the ones it needs.
  for (const step of plan.steps) {
    if (done.has(step.id)) continue;
    if ((await load(pool, runId)).status === 'cancelled') return { runId, status: 'cancelled' };
    // Checked before every step: a protocol edited during the run pauses it (R4, R5).
    if (await edited(pool)) return pause(pool);
    try { await assertRunnable(pool, run.version_id); } catch (err) { return stop(null, err); }
    await addStep(pool, { runId, name: step.id, status: failed.has(step.id) ? 'retried' : 'started' });
    try {
      const detail = await KINDS[step.kind](context, step);
      await addStep(pool, { runId, name: step.id, status: 'succeeded', detail });
      done.set(step.id, detail);
    } catch (err) { return stop(step.id, err); }
  }
  return withTransaction(pool, async (client) => {
    const study = await lockStudy(client, run.study_id);
    if ((await load(client, runId)).status === 'cancelled') return { runId, status: 'cancelled' };
    if (await edited(client)) return pause(client);
    await addStep(client, { runId, name: RUN, status: 'succeeded' });
    if (study.state === 'running') await move(client, study, 'evaluating', userId);
    return { runId, status: 'succeeded' };
  });
}

// Runs or resumes. One executor per run at a time.
async function executeRun(pool, options) {
  const lock = await pool.connect();
  try {
    const got = (await lock.query("SELECT pg_try_advisory_lock(hashtext('run'), $1) AS ok", [options.runId])).rows[0].ok;
    if (!got) throw new Error('this run is already being executed');
    try { return await steps(pool, options); } finally {
      await lock.query("SELECT pg_advisory_unlock(hashtext('run'), $1)", [options.runId]);
    }
  } finally { lock.release(); }
}

const cancelRun = (pool, { runId, userId }) => withTransaction(pool, async (client) => {
  const { run } = await load(client, runId);
  await lockStudy(client, run.study_id);
  const { status } = await load(client, runId);
  if (status === 'succeeded' || status === 'cancelled') throw new Error(`the run has already ${status === 'succeeded' ? 'finished' : 'been cancelled'}`);
  await addStep(client, { runId, name: RUN, status: 'cancelled', detail: { userId } });
});

// After re-approval: a new run of the new version on the same data. The paused run is closed, pointing to it.
async function continueRun(pool, { runId, userId }) {
  const { run, plan, status } = await load(pool, runId);
  if (status !== 'paused') throw new Error(`the run is ${status}, not paused`);
  const latest = (await pool.query('SELECT latest_version($1) AS id', [run.study_id])).rows[0].id;
  const next = await compile(pool, { versionId: latest, datasetId: plan.dataset_id });
  const created = await createRun(pool, { planId: next.id, userId });
  await addStep(pool, { runId, name: RUN, status: 'cancelled', detail: { supersededBy: created.id, userId } });
  return created;
}

// What must match on replay: everything computed, not when it ran or how long it took.
const computed = (kind, detail) => (kind === 'capability' ? { outputs: detail.outputs,
  checksum: detail.provenance.checksum, inputHash: detail.provenance.inputHash, outputHash: detail.provenance.outputHash }
  : JSON.parse(JSON.stringify(detail)));

// Recomputes a finished run from its plan and data and compares hashes (PLAN §13). The run is not changed.
async function replayRun(pool, { runId, userId, runner, root }) {
  const { run, plan, steps: logged, status } = await load(pool, runId);
  if (status !== 'succeeded') throw new Error(`the run is ${status}; only a finished run can be replayed`);
  const done = new Map(logged.filter((s) => s.status === 'succeeded' && s.name !== RUN).map((s) => [s.name, s.detail]));
  const context = { db: pool, run, plan, userId, runner, root, done };
  const compared = [];
  for (const step of plan.steps) {
    const before = sha256(computed(step.kind, done.get(step.id)));
    try {
      const after = sha256(computed(step.kind, await KINDS[step.kind](context, step)));
      compared.push({ step: step.id, match: before === after, before, after });
    } catch (err) { compared.push({ step: step.id, match: false, before, reason: err.message.slice(0, 500) }); }
  }
  return { runId, match: compared.every((c) => c.match), steps: compared };
}

async function runLog(db, runId) {
  const { run, plan, steps: logged, status } = await load(db, runId);
  return { runId, versionId: run.version_id, planId: plan.id, planHash: plan.hash, status, steps: logged };
}

module.exports = { createRun, executeRun, continueRun, cancelRun, replayRun, runLog };
