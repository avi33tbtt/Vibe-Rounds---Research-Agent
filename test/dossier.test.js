const test = require('node:test');
const assert = require('node:assert');
const { finishedRun } = require('./helpers/finished');
const { reviewedRun } = require('./helpers/dossier');
const { buildDossier, completeStudy, toMarkdown } = require('../packages/core/study/dossier');

test('no dossier before the reviews', async (t) => {
  const { pool, study } = await finishedRun(t);
  await assert.rejects(buildDossier(pool, { studyId: study.id }), /reviews of this run come first/);
});

test('the dossier holds versions, provenance and questions, and is the same each time', async (t) => {
  const { pool, study, researcher } = await reviewedRun(t);
  const d = await completeStudy(pool, { studyId: study.id, userId: researcher.id });
  assert.strictEqual(d.checksum, (await buildDossier(pool, { studyId: study.id })).checksum);
  assert.strictEqual((await pool.query('SELECT state FROM study WHERE id = $1', [study.id])).rows[0].state, 'complete');
  assert.ok(d.versions.some((v) => v.approvedBy));
  assert.ok(d.provenance.capabilities.length);
  assert.ok(d.results.length);
  const text = toMarkdown(d);
  for (const part of [/Synthetic data only/, /## Limitations/, /## Further questions/, new RegExp(d.checksum)]) assert.match(text, part);
});
