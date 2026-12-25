// The model as agents see it: off by default, every call recorded and counted against the study's budget.
const { createHash } = require('node:crypto');
const { askModel } = require('./provider');
const { readSettings, open } = require('./settings');
const { guard } = require('./guard');

async function usable(db, secret) {
  const s = await readSettings(db);
  if (!s.enabled) throw new Error('AI is off');
  if (!s.sealedKey || !s.model) throw new Error('save a model key and a model name first');
  return { ...s, apiKey: open(s.sealedKey, secret) };
}

// Counts and records in one transaction, so two calls at once cannot both take the last place.
async function reserve(pool, studyId, maxCalls, row) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('vrr-budget'), $1)", [studyId]);
    const used = (await client.query('SELECT count(*)::int AS n FROM model_call WHERE study_id = $1', [studyId])).rows[0].n;
    if (used >= maxCalls) throw new Error(`the study's budget of ${maxCalls} model calls is used up`);
    await client.query('INSERT INTO model_call (study_id, role, provider, model, prompt_hash) VALUES ($1,$2,$3,$4,$5)', [studyId, ...row]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function createModel({ pool, secret = process.env.APP_SECRET, ask = askModel }) {
  return {
    // `input` leaves only as far as `shape` allows it (R8). `system` is fixed text from this code.
    async call({ studyId, role, system, input, shape }) {
      const s = await usable(pool, secret);
      const user = JSON.stringify(await guard(pool, shape, input));
      const hash = createHash('sha256').update(system).digest('hex');
      await reserve(pool, studyId, s.maxCalls, [role, s.provider, s.model, hash]);
      return ask(s, { system, user, maxTokens: s.maxTokens });
    },
    // A fixed sentence and no data; not tied to a study.
    async test() {
      const s = await usable(pool, secret);
      await ask(s, { system: 'This is a connection test.', user: 'Reply OK', maxTokens: 50 });
      return { ok: true, model: s.model };
    },
  };
}

module.exports = { createModel };
