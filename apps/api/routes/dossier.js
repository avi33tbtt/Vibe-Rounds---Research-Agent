// The dossier of a study (PLAN §7): read or export it, and mark the study complete.
const express = require('express');
const { act, read, write, idOf, Refused } = require('./http');
const { buildDossier, completeStudy, toMarkdown } = require('../../../packages/core/study/dossier');

module.exports = ({ pool }) => {
  const r = express.Router();
  const ids = (req, from) => ({ studyId: idOf(req.params.id), ...(from?.runId !== undefined && { runId: idOf(from.runId) }) });

  r.get('/studies/:id/dossier', read, act(async (req) => {
    const format = req.query.format || 'json';
    if (!['json', 'markdown'].includes(format)) throw new Refused(400, 'format is json or markdown');
    const dossier = await buildDossier(pool, ids(req, req.query));
    return format === 'json' ? dossier : { filename: `dossier-${dossier.study.id}.md`, text: toMarkdown(dossier) };
  }));

  r.post('/studies/:id/dossier', write, act((req) => completeStudy(pool, { ...ids(req, req.body), userId: req.user.id })));
  return r;
};
