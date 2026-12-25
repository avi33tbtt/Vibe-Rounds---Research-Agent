// Runs of a study: start, resume, cancel, carry on after re-approval, replay. A run executes within its request.
const path = require('node:path');
const express = require('express');
const { act, read, write, idOf, found, Refused } = require('./http');
const { compile } = require('../../../packages/core/execution/compile');
const { createRun, executeRun, continueRun, cancelRun, replayRun, runLog } = require('../../../packages/core/execution/executor');
const { deviations } = require('../../../packages/core/execution/deviations');
const { sandboxRunner } = require('../../../packages/core/runtime/sandbox');

const ROOT = path.join(__dirname, '../../..');

module.exports = ({ pool }) => {
  const r = express.Router();
  const rows = async (sql, params) => (await pool.query(sql, params)).rows;
  const runId = async (req) => {
    const id = idOf(req.params.id);
    found((await rows('SELECT 1 FROM run WHERE id = $1', [id]))[0], 'run');
    return id;
  };
  const options = (req, id) => ({ runId: id, userId: req.user.id, runner: sandboxRunner, root: ROOT });

  r.get('/studies/:id/runs', read, act(async (req) => {
    const runs = await rows(
      `SELECT r.id, v.version, r.started_at AS "startedAt", u.username AS "startedBy", p.id AS "datasetId", p.name AS dataset
       FROM run r JOIN protocol_version v ON v.id = r.version_id JOIN app_user u ON u.id = r.started_by
       LEFT JOIN LATERAL (SELECT d.id, d.name FROM step s JOIN investigation_plan i ON i.id = (s.detail->>'planId')::int
         JOIN dataset d ON d.id = i.dataset_id WHERE s.run_id = r.id AND s.name = 'run' AND s.status = 'started' LIMIT 1) p ON true
       WHERE v.study_id = $1 ORDER BY r.id DESC`, [idOf(req.params.id)]);
    return Promise.all(runs.map(async (run) => {
      const log = await runLog(pool, run.id);
      const plan = (await rows('SELECT steps, snapshot_hash FROM investigation_plan WHERE id = $1', [log.planId]))[0];
      return { ...run, status: log.status, planHash: log.planHash, snapshot: plan.snapshot_hash, plan: plan.steps,
        log: log.steps, deviations: await deviations(pool, run.id) };
    }));
  }));

  r.post('/studies/:id/runs', write, act(async (req) => {
    const version = found((await rows('SELECT latest_version($1) AS id', [idOf(req.params.id)]))[0]?.id, 'protocol version');
    const plan = await compile(pool, { versionId: version, datasetId: idOf(req.body?.datasetId) });
    const run = await createRun(pool, { planId: plan.id, userId: req.user.id });
    return executeRun(pool, options(req, run.id));
  }));

  r.post('/runs/:id/resume', write, act(async (req) => {
    const id = await runId(req);
    if ((await runLog(pool, id)).status === 'cancelled') throw new Refused(400, 'the run was cancelled');
    return executeRun(pool, options(req, id));
  }));
  r.post('/runs/:id/cancel', write, act(async (req) => {
    await cancelRun(pool, { runId: await runId(req), userId: req.user.id });
    return { ok: true };
  }));
  r.post('/runs/:id/continue', write, act(async (req) => {
    const next = await continueRun(pool, { runId: await runId(req), userId: req.user.id });
    return executeRun(pool, options(req, next.id));
  }));
  r.post('/runs/:id/replay', write, act(async (req) => replayRun(pool, options(req, await runId(req)))));
  return r;
};
