// The study plan: read, new protocol version, stage moves and feasibility.
const express = require('express');
const { requireRole } = require('../auth');
const { act, read, write, idOf, found, Refused } = require('./http');
const { transition } = require('../../../packages/core/study/study');
const { addVersion } = require('../../../packages/core/study/protocol');
const { approve } = require('../../../packages/core/study/approval');
const { changedFields, MATERIAL } = require('../../../packages/core/execution/deviations');
const { assess } = require('../../../packages/core/feasibility/assess');

// Approved, running and later states are reached only by approving and running (R4), never by hand.
const MANUAL = ['knowledge', 'designed', 'feasibility', 'protocol-ready', 'rejected', 'cancelled'];

module.exports = ({ pool }) => {
  const r = express.Router();
  const rows = async (sql, params) => (await pool.query(sql, params)).rows;
  const studyOf = async (req) => found(
    (await rows('SELECT id, title, state FROM study WHERE id = $1', [idOf(req.params.id)]))[0], 'study');

  r.get('/studies/:id', read, act(async (req) => {
    const study = await studyOf(req);
    const versions = await rows(
      `SELECT v.id, v.version, v.content, v.hash, v.reason, v.created_at AS "createdAt", c.username AS "createdBy",
              p.username AS "approvedBy", a.approved_at AS "approvedAt",
              (SELECT json_build_object('id', f.id, 'snapshot', f.snapshot_hash, 'result', f.result, 'at', f.created_at)
               FROM feasibility f WHERE f.version_id = v.id ORDER BY f.id DESC LIMIT 1) AS feasibility
       FROM protocol_version v JOIN app_user c ON c.id = v.created_by
       LEFT JOIN approval a ON a.version_id = v.id LEFT JOIN app_user p ON p.id = a.approved_by
       WHERE v.study_id = $1 ORDER BY v.version DESC`, [study.id]);
    return { ...study, versions };
  }));

  r.post('/studies/:id/versions', write, act(async (req) => {
    const study = await studyOf(req);
    const { content, reason, base = 0 } = req.body || {};
    // Two people editing at once: the second is told, not silently merged over the first.
    const [{ latest }] = await rows('SELECT coalesce(max(version), 0)::int AS latest FROM protocol_version WHERE study_id = $1', [study.id]);
    if (base !== latest) throw new Refused(409, `the protocol is now at version ${latest}; reload before saving`);
    if (latest && !String(reason || '').trim()) throw new Refused(400, 'say why the protocol changed');
    return addVersion(pool, { studyId: study.id, content, reason, userId: req.user.id });
  }));

  r.post('/studies/:id/state', write, act(async (req) => {
    const study = await studyOf(req);
    const to = req.body?.to;
    if (!MANUAL.includes(to)) throw new Refused(400, 'that state cannot be set by hand');
    if (to === 'protocol-ready' && !(await rows('SELECT 1 FROM protocol_version WHERE study_id = $1', [study.id])).length) {
      throw new Refused(400, 'save a protocol version first');
    }
    await transition(pool, { studyId: study.id, to, userId: req.user.id }).catch((err) => {
      throw err.message.startsWith('illegal transition') ? new Refused(400, err.message) : err;
    });
    return { ...study, state: to };
  }));

  r.post('/versions/:id/feasibility', write, act(async (req) => assess(pool,
    { versionId: idOf(req.params.id), datasetId: idOf(req.body?.datasetId), userId: req.user.id })));

  // The hash is of what the approver was shown (R4).
  r.post('/versions/:id/approve', requireRole('reviewer', 'admin'), act(async (req) => {
    await approve(pool, { versionId: idOf(req.params.id), hash: String(req.body?.hash || ''), userId: req.user.id });
    return { ok: true };
  }));

  r.get('/studies/:id/compare', read, act(async (req) => {
    const study = await studyOf(req);
    const content = async (v) => found((await rows('SELECT content FROM protocol_version WHERE study_id = $1 AND version = $2',
      [study.id, idOf(v)]))[0], 'version').content;
    const [before, after] = [await content(req.query.from), await content(req.query.to)];
    return changedFields(before, after).map((field) => ({ field, material: MATERIAL.includes(field),
      before: before[field] ?? null, after: after[field] ?? null }));
  }));
  return r;
};
