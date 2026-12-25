const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('./helpers/server');
const { loadWeb } = require('./helpers/web');

test('the guide, limits and a loadable sample batch', async (t) => {
  const { signIn } = await serve(t);
  const user = await signIn('researcher');
  const { load, html } = await loadWeb(t);
  const { default: About, SAMPLE } = await load('screens/About.jsx');
  const page = html(About, { user: { role: 'researcher' } });
  for (const text of [/Getting started/, /Load sample data/, /Not for clinical use/]) assert.match(page, text);
  assert.doesNotMatch(html(About, { user: { role: 'reviewer' } }), /<button/);
  assert.strictEqual((await user('/datasets/synthetic', SAMPLE)).status, 200);
});
