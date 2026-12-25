// Auto mode (PLAN §9.1): start, pause, stop and take over, and what is happening. The run carries on after the
// request that started it. There is no way here to approve a version (R4, R5).
const express = require('express');
const { act, read, write, idOf, found, Refused } = require('./http');
const { autoRun, control } = require('../../../packages/core/agents/auto');
const { readSettings } = require('../../../packages/core/agents/settings');

module.exports = ({ pool, model }) => {
  const r = express.Router();
  const rows = async (sql, params) => (await pool.query(sql, params)).rows;
  const studyOf = async (req) => found((await rows('SELECT id, mode FROM study WHERE id = $1', [idOf(req.params.id)]))[0], 'study');
  const running = async (studyId) => (await rows(
    `SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objsubid = 2 AND granted
     AND classid = hashtext('auto')::oid AND objid = $1::int::oid
     AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`, [studyId])).length > 0;

  r.get('/studies/:id/auto', read, act(async (req) => {
    const study = await studyOf(req);
    return {
      mode: study.mode,
      running: await running(study.id),
      events: await rows(`SELECT e.id, e.kind, e.detail, e.at, u.username FROM auto_event e JOIN app_user u ON u.id = e.user_id
        WHERE e.study_id = $1 ORDER BY e.id DESC LIMIT 30`, [study.id]),
      agents: await rows('SELECT id, role, kind, at FROM agent_log WHERE study_id = $1 ORDER BY id DESC LIMIT 20', [study.id]),
    };
  }));

  r.post('/studies/:id/auto', write, act(async (req) => {
    const study = await studyOf(req);
    const action = req.body?.action;
    if (action !== 'start') {
      await control(pool, { studyId: study.id, userId: req.user.id, kind: action });
      return { ok: true };
    }
    if (study.mode !== 'auto') throw new Refused(409, 'switch the study to auto mode first');
    if (!(await readSettings(pool)).enabled) throw new Refused(400, 'auto mode needs a model; an admin turns it on in Settings');
    const datasetId = idOf(req.body?.datasetId);
    found((await rows('SELECT 1 FROM dataset WHERE id = $1', [datasetId]))[0], 'dataset');
    await new Promise((started, refused) => {
      autoRun({ pool, model, studyId: study.id, userId: req.user.id, datasetId, onStart: started })
        .catch((err) => { console.error(`auto run of study ${study.id}: ${err.message}`); refused(err); });
    });
    return { ok: true };
  }));
  return r;
};
