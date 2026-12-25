// Asking agents, in human-operated mode: the user asks, then accepts, edits or rejects.
const express = require('express');
const { act, read, write, idOf, found, Refused } = require('./http');
const { runAgent } = require('../../../packages/core/agents/loop');
const { advisor, partsOf, merge } = require('../../../packages/core/agents/advisor');
const { control } = require('../../../packages/core/agents/auto');
const { readSettings } = require('../../../packages/core/agents/settings');
const { addVersion } = require('../../../packages/core/study/protocol');

module.exports = ({ pool, model }) => {
  const r = express.Router();
  const one = async (sql, params) => (await pool.query(sql, params)).rows[0];
  const studyOf = async (id) => found(await one('SELECT * FROM study WHERE id = $1', [idOf(id)]), 'study');
  const latestOf = (studyId) => one('SELECT version, content FROM protocol_version WHERE study_id = $1 ORDER BY version DESC LIMIT 1', [studyId]);

  r.post('/studies/:id/mode', write, act(async (req) => {
    const study = await studyOf(req.params.id);
    const mode = req.body?.mode;
    if (!['human', 'auto'].includes(mode)) throw new Refused(400, 'the mode is human or auto');
    if (mode === 'auto' && !(await readSettings(pool)).enabled) throw new Refused(400, 'auto mode needs a model; an admin turns it on in Settings');
    // Leaving auto mode is a take over: a run in progress hands back at its next stage.
    if (mode === 'human' && study.mode === 'auto') await control(pool, { studyId: study.id, userId: req.user.id, kind: 'takeover' });
    return one('UPDATE study SET mode = $2 WHERE id = $1 RETURNING id, mode', [study.id, mode]);
  }));

  r.get('/studies/:id/suggestions', read, act(async (req) => (await pool.query(
    `SELECT s.id, s.base_version AS "baseVersion", s.fields, u.username AS "requestedBy", a.outcome
     FROM suggestion s JOIN app_user u ON u.id = s.requested_by LEFT JOIN suggestion_answer a ON a.suggestion_id = s.id
     WHERE s.study_id = $1 ORDER BY s.id DESC LIMIT 20`, [(await studyOf(req.params.id)).id])).rows));

  r.post('/studies/:id/suggestions', write, act(async (req) => {
    const study = await studyOf(req.params.id);
    const request = String(req.body?.request || '').trim();
    if (!request || request.length > 1000) throw new Refused(400, 'say what you want suggested, in up to 1000 characters');
    const latest = await latestOf(study.id);
    const { turn, output } = await runAgent({ pool, model, role: advisor, studyId: study.id, userId: req.user.id,
      input: { title: study.title, request, protocol: partsOf(latest?.content) } });
    return one('INSERT INTO suggestion (study_id, turn, base_version, fields, requested_by) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [study.id, turn, latest?.version || 0, JSON.stringify(output.suggestions), req.user.id]);
  }));

  // body: { accept: false } or { accept: true, values: { part: text } } with any edits made.
  r.post('/suggestions/:id', write, act(async (req) => {
    const s = found(await one(`SELECT s.*, a.outcome FROM suggestion s LEFT JOIN suggestion_answer a ON a.suggestion_id = s.id
      WHERE s.id = $1`, [idOf(req.params.id)]), 'suggestion');
    if (s.outcome) throw new Refused(409, 'that suggestion has been answered');
    const answer = (outcome, versionId) => one(
      'INSERT INTO suggestion_answer (suggestion_id, outcome, version_id, user_id) VALUES ($1,$2,$3,$4) RETURNING outcome',
      [s.id, outcome, versionId, req.user.id]);
    if (req.body?.accept === false) return answer('rejected', null);
    const { values } = req.body || {};
    if (req.body?.accept !== true || !values || typeof values !== 'object' || !Object.keys(values).length) {
      throw new Refused(400, 'choose what to accept');
    }
    const latest = await latestOf(s.study_id);
    if ((latest?.version || 0) !== s.base_version) throw new Refused(409, 'the protocol has changed since this was suggested; ask again');
    const edited = Object.entries(values).some(([part, v]) => s.fields.find((f) => f.part === part)?.value !== v);
    const version = await addVersion(pool, { studyId: s.study_id, content: merge(latest?.content, values), userId: req.user.id,
      reason: `agent suggestion ${s.id} ${edited ? 'edited and accepted' : 'accepted'}` });
    return answer(edited ? 'edited' : 'accepted', version.id);
  }));
  return r;
};
