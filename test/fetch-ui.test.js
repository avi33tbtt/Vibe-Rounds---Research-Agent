const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');
const { generate } = require('../packages/core/context/synthetic');
const { fetchBundle, isPublic } = require('../packages/core/context/fhir-fetch');

// A small FHIR server: two pages of patients, one page of everything else.
async function fhirServer(t, { next } = {}) {
  const all = generate({ patients: 6 }).entry.map((e) => e.resource);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const type = url.pathname.slice(1);
    const second = url.searchParams.has('p2');
    let found = all.filter((r) => r.resourceType === type);
    if (type === 'Patient') found = second ? found.slice(3) : found.slice(0, 3);
    const link = type === 'Patient' && !second ? [{ relation: 'next', url: next || '/Patient?p2=1' }] : [];
    res.end(JSON.stringify({ resourceType: 'Bundle', link, entry: found.map((resource) => ({ resource })) }));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { url: `http://127.0.0.1:${server.address().port}`, total: all.length };
}

test('private and special addresses are refused', async () => {
  for (const a of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0',
    '::1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', 'not-an-address']) {
    assert.strictEqual(isPublic(a), false, a);
  }
  assert.ok(isPublic('93.184.216.34') && isPublic('2606:4700::1111'));
  for (const url of ['https://127.0.0.1/fhir', 'https://[::1]/', 'https://localhost/', 'https://2130706433/']) {
    await assert.rejects(fetchBundle(url), /private/, url);
  }
  await assert.rejects(fetchBundle('http://example.org/'), /https/);
  await assert.rejects(fetchBundle('file:///etc/passwd'), /web address/);
});

test('fetches every page as a job; paging cannot leave the server', async (t) => {
  const source = await fhirServer(t);
  const { signIn } = await serve(t, { allowPrivateFhir: true });
  const user = await signIn('researcher');
  const reviewer = await signIn('reviewer');
  const body = { name: 'f', url: source.url, synthetic: true };
  assert.strictEqual((await reviewer('/datasets/fetch', body)).status, 403);
  assert.strictEqual((await user('/datasets/fetch', { ...body, synthetic: false })).status, 400);
  const { id } = (await user('/datasets/fetch', body)).body;
  let job;
  for (let i = 0; i < 100 && job?.status !== 'done'; i++) {
    await new Promise((ok) => setTimeout(ok, 50));
    job = (await user(`/jobs/${id}`)).body;
    assert.notStrictEqual(job.status, 'failed', job.error);
  }
  assert.strictEqual(job.resources, source.total);
  assert.strictEqual((await user('/datasets')).body[0].patients, 6);
  const away = await fhirServer(t, { next: 'http://127.0.0.2:1/Patient' });
  await assert.rejects(fetchBundle(away.url, { allowPrivate: true }), /another address/);

  const { load, html } = await loadWeb(t);
  const { Progress } = await load('screens/Fetch.jsx');
  assert.match(html(Progress, { job: { status: 'running', resources: 3, type: 'Patient' } }), /3 resources so far/);
});
