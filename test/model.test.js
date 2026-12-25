const test = require('node:test');
const assert = require('node:assert');
const { freshDb } = require('./helpers/db');
const { stubModel, stubAsk, SECRET } = require('./helpers/model');
const { createModel } = require('../packages/core/agents/model');
const { readSettings, saveSettings, publicSettings, open } = require('../packages/core/agents/settings');
const { askModel } = require('../packages/core/agents/provider');
const { createUser } = require('../apps/api/auth');

async function study(pool) {
  const u = await createUser(pool, { username: 'm', password: 'long-enough-1', role: 'researcher' });
  const p = (await pool.query('INSERT INTO project (name, created_by) VALUES ($1,$2) RETURNING id', ['p', u.id])).rows[0];
  return (await pool.query('INSERT INTO study (project_id, title, created_by) VALUES ($1,$2,$3) RETURNING id', [p.id, 's', u.id])).rows[0].id;
}

test('off by default, key sealed and never shown, budget enforced', async (t) => {
  const pool = await freshDb(t);
  const studyId = await study(pool);
  const call = { studyId, role: 'r', system: 's', input: 'u', shape: { text: 10 } };
  const stub = stubAsk(['one', 'two', 'three']);
  const off = createModel({ pool, secret: SECRET, ask: stub.ask });
  await assert.rejects(off.call(call), /AI is off/);
  await assert.rejects(saveSettings(pool, { apiKey: 'abcdefgh1234' }, undefined), /APP_SECRET/);

  const { model, sent } = await stubModel(pool, ['one', 'two', 'three'], { maxCalls: 2 });
  const saved = await readSettings(pool);
  assert.ok(!JSON.stringify(await pool.query('SELECT * FROM app_setting').then((r) => r.rows)).includes('stub-key-123456'));
  assert.strictEqual(open(saved.sealedKey, SECRET), 'stub-key-123456');
  assert.throws(() => open(saved.sealedKey, 'another-secret-entirely'), /APP_SECRET/);
  assert.ok(!('sealedKey' in publicSettings(saved)));
  await assert.rejects(saveSettings(pool, { provider: 'openai' }, SECRET), /new provider/);
  await assert.rejects(saveSettings(pool, { maxCalls: 0 }, SECRET), /maxCalls/);

  const results = await Promise.allSettled([model.call(call), model.call(call), model.call(call)]);
  assert.strictEqual(results.filter((r) => r.status === 'fulfilled').length, 2);
  assert.strictEqual(sent.length, 2);
  assert.strictEqual(stub.sent.length, 0);
});

test('a provider error never carries the key or the reply body', async () => {
  const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({ error: 'sk-secret' }) });
  await assert.rejects(askModel({ provider: 'openai', apiKey: 'sk-secret', model: 'm' }, { system: 's', user: 'u', maxTokens: 5 }, fetchImpl),
    (e) => /key was rejected/.test(e.message) && !e.message.includes('sk-secret'));
});
