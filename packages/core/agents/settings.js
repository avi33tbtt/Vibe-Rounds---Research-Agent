// Model settings and budgets. Off until an admin turns it on. The key is encrypted at rest (PLAN §9.2).
const { createCipheriv, createDecipheriv, createHash, randomBytes } = require('node:crypto');
const { PROVIDERS } = require('./provider');

const KEY = /^[\x21-\x7e]{8,500}$/; // printable, no spaces: it is sent in a header
const MODEL = /^[A-Za-z0-9._:/-]{3,100}$/;
// name -> [default, min, max]. Per study, except tokens (per call) and minutes (per agent turn).
const BUDGETS = { maxCalls: [50, 1, 1000], maxTokens: [1500, 100, 8000], maxMinutes: [5, 1, 30], maxRuns: [20, 1, 500] };

const keyOf = (secret) => {
  if (typeof secret !== 'string' || secret.length < 16) {
    throw new Error('the server needs APP_SECRET (at least 16 characters) before it can hold a model key');
  }
  return createHash('sha256').update(secret).digest();
};

function seal(text, secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyOf(secret), iv);
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64')).join('.');
}

function open(sealed, secret) {
  const [iv, tag, body] = sealed.split('.').map((p) => Buffer.from(p, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', keyOf(secret), iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('the saved key cannot be opened with this APP_SECRET; save the key again');
  }
}

// The saved settings. `sealedKey` stays sealed until a call needs it.
async function readSettings(db) {
  const { rows } = await db.query("SELECT key, value FROM app_setting WHERE key LIKE 'ai.%'");
  const saved = Object.fromEntries(rows.map((r) => [r.key.slice(3), r.value]));
  return {
    enabled: saved.enabled === 'true', provider: saved.provider ?? 'openrouter', model: saved.model ?? '',
    sealedKey: saved.sealedKey ?? '', keyLast4: saved.keyLast4 ?? '',
    ...Object.fromEntries(Object.entries(BUDGETS).map(([k, [d]]) => [k, Number(saved[k] ?? d)])),
  };
}

// What may leave the server: the key is write-only.
const publicSettings = ({ sealedKey, ...rest }) => ({
  ...rest, hasKey: !!sealedKey,
  providers: Object.entries(PROVIDERS).map(([id, { label, hint }]) => ({ id, label, hint })),
});

// An empty key or model keeps the saved one. A new provider needs both again, so a key never moves host.
async function saveSettings(db, body, secret) {
  const now = await readSettings(db);
  const { enabled = now.enabled, provider = now.provider, apiKey = '', model = '' } = body ?? {};
  if (typeof enabled !== 'boolean') throw new Error('enabled must be true or false');
  if (!Object.hasOwn(PROVIDERS, provider)) throw new Error('unknown provider');
  if (apiKey !== '' && !(typeof apiKey === 'string' && KEY.test(apiKey))) throw new Error('the key needs 8 to 500 characters with no spaces');
  if (model !== '' && !(typeof model === 'string' && MODEL.test(model))) throw new Error('that is not a model name');
  if (provider !== now.provider && now.sealedKey && (!apiKey || !model)) throw new Error("a new provider needs that provider's key and model");
  const next = { enabled, provider, model: model || now.model,
    sealedKey: apiKey ? seal(apiKey, secret) : now.sealedKey,
    keyLast4: apiKey ? (apiKey.length >= 12 ? apiKey.slice(-4) : '') : now.keyLast4 };
  for (const [k, [, min, max]] of Object.entries(BUDGETS)) {
    const v = body?.[k] ?? now[k];
    if (!Number.isInteger(v) || v < min || v > max) throw new Error(`${k} must be a whole number from ${min} to ${max}`);
    next[k] = v;
  }
  // One statement, so a key is never saved against the wrong provider.
  await db.query(
    `INSERT INTO app_setting (key, value) SELECT * FROM unnest($1::text[], $2::text[])
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [Object.keys(next).map((k) => `ai.${k}`), Object.values(next).map(String)]);
  return readSettings(db);
}

module.exports = { readSettings, saveSettings, publicSettings, open, BUDGETS };
