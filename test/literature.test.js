const test = require('node:test');
const assert = require('node:assert');
const { studyFixture } = require('./helpers/study');
const { pmc } = require('./helpers/pmc');
const L = require('../packages/core/knowledge/literature');

test('references are stored only when the id resolves', async (t) => {
  const { pool, study } = await studyFixture(t);
  const stub = pmc();
  const found = await L.searchLiterature(pool, 'albuminuria decline', stub);
  assert.strictEqual(found.length, 2);
  assert.ok(!/<h4>|a@b\.org/.test(found[0].abstract));
  const save = (id) => L.saveReference(pool, { studyId: study.id, query: 'q', ...id }, stub);
  const one = await save({ pmid: '11111' });
  assert.strictEqual(one.source, 'europepmc');
  assert.strictEqual((await save({ doi: '10.1000/DEMO.1'.toLowerCase() })).id, one.id);
  await assert.rejects(save({ pmid: '99999' }), /does not resolve/);
  await assert.rejects(save({ doi: '10.1000/none' }), /does not resolve/);
  await assert.rejects(save({ pmid: '1" OR x' }), /PMID or a DOI/);
  const before = stub.urls.length;
  await assert.rejects(L.searchLiterature(pool, 'notes on Patient/abc', stub), /not allowed to leave/);
  assert.strictEqual(stub.urls.length, before);
});
