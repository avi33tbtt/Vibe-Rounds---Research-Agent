const express = require('express');
const { act, read, write, idOf, found, Refused } = require('./http');
const { createProject, createStudy } = require('../../../packages/core/study/study');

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
  return r;
};
