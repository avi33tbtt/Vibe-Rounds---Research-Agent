const express = require('express');
const { act, read, write, idOf, found, Refused } = require('./http');
const { createProject, createStudy } = require('../../../packages/core/study/study');
const { addVersion, validateProtocol } = require('../../../packages/core/study/protocol');

const FORMAT = 'vrr-study/1';

const name = (v) => {
  if (typeof v !== 'string' || !v.trim() || v.length > 200) throw new Refused(400, 'a name of up to 200 characters is required');
  return v.trim();
};

module.exports = ({ pool }) => {
  const r = express.Router();
  const rows = async (sql, params) => (await pool.query(sql, params)).rows;

  r.get('/projects', read, act(() => rows(
    `SELECT p.id, p.name, coalesce(json_agg(json_build_object('id', s.id, 'title', s.title, 'state', s.state)
            ORDER BY s.id) FILTER (WHERE s.id IS NOT NULL), '[]') AS studies
     FROM project p LEFT JOIN study s ON s.project_id = p.id GROUP BY p.id ORDER BY p.id DESC`)));

  r.post('/projects', write, act((req) => createProject(pool, { name: name(req.body?.name), userId: req.user.id })));

  r.post('/projects/:id/studies', write, act(async (req) => {
    const projectId = idOf(req.params.id);
    found((await rows('SELECT 1 FROM project WHERE id = $1', [projectId]))[0], 'project');
    return createStudy(pool, { projectId, title: name(req.body?.title), userId: req.user.id });
  }));

  // The protocol history only. Approvals, runs and results belong to this installation and are not carried.
  r.get('/studies/:id/file', read, act(async (req) => {
    const id = idOf(req.params.id);
    const study = found((await rows('SELECT title FROM study WHERE id = $1', [id]))[0], 'study');
    return { format: FORMAT, title: study.title,
      versions: await rows('SELECT content, reason FROM protocol_version WHERE study_id = $1 ORDER BY version', [id]) };
  }));

  // Opens as a new draft study, so it needs approval here before it can run (R4).
  r.post('/projects/:id/open', write, act(async (req) => {
    const projectId = idOf(req.params.id);
    found((await rows('SELECT 1 FROM project WHERE id = $1', [projectId]))[0], 'project');
    const file = req.body?.file;
    if (file?.format !== FORMAT || !Array.isArray(file.versions) || file.versions.length > 200) {
      throw new Refused(400, 'that is not a study file');
    }
    const bad = file.versions.findIndex((v, i) => validateProtocol(v?.content).length || (i && !String(v.reason || '').trim()));
    if (bad >= 0) throw new Refused(400, `version ${bad + 1} in the file is not a valid protocol`);
    const study = await createStudy(pool, { projectId, title: name(file.title), userId: req.user.id });
    for (const v of file.versions) {
      await addVersion(pool, { studyId: study.id, content: v.content, reason: v.reason, userId: req.user.id });
    }
    return study;
  }));
  return r;
};
