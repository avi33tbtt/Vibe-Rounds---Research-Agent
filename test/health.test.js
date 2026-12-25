const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../apps/api/app');

test('health answers ok', async (t) => {
  const server = createApp().listen(0);
  t.after(() => server.close());
  const res = await fetch(`http://127.0.0.1:${server.address().port}/health`);
  assert.deepStrictEqual(await res.json(), { ok: true });
});
