// The base of every service connector (PLAN §5.5): service-account sign-in, timeouts, errors and build identity.
// Credentials come from the environment and never appear in an error or a result.
const { sha256 } = require('../packages/core/canonical');

const APPS = {
  cohort: { login: '/api/auth/login', userField: 'email', describe: '/api/analytics/catalog' },
  case: { login: '/api/auth/login', userField: 'email', describe: '/api/case-analytics/catalog' },
  patterns: { login: '/api/sign-in', userField: 'username', describe: null },
};

class ConnectorError extends Error {
  constructor(app, code, message, status) {
    super(`${app}: ${message}`);
    Object.assign(this, { name: 'ConnectorError', app, code, status });
  }
}

function connect(app, { baseUrl, username, password, timeoutMs = 30_000 }) {
  const spec = APPS[app];
  if (!spec) throw new Error(`unknown app: ${app}`);
  if (!baseUrl || !username || !password) throw new ConnectorError(app, 'config', 'base URL and service account are required');
  const base = new URL(baseUrl);
  // A password goes over plain http only to this machine.
  if (base.protocol !== 'https:' && !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) {
    throw new ConnectorError(app, 'config', 'the base URL must use https');
  }
  let cookie = null;

  async function send(method, path, { body, headers = {} } = {}) {
    let res;
    let text;
    try {
      res = await fetch(new URL(path, base), {
        method, redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
        headers: { ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }), ...headers },
        body: body && JSON.stringify(body),
      });
      text = await res.text();
    } catch (err) {
      const slow = err.name === 'TimeoutError';
      throw new ConnectorError(app, slow ? 'timeout' : 'unreachable', slow ? `no answer to ${path}` : `cannot reach ${path}`);
    }
    let json;
    try { json = JSON.parse(text); } catch { json = null; }
    return { status: res.status, json, setCookie: res.headers.getSetCookie() };
  }

  async function login() {
    cookie = null;
    const r = await send('POST', spec.login, { body: { [spec.userField]: username, password } });
    if (r.status !== 200 || !r.setCookie.length) throw new ConnectorError(app, 'auth', `sign-in refused (${r.status})`, r.status);
    cookie = r.setCookie.map((c) => c.split(';')[0]).join('; ');
  }

  // Signs in when needed, and once more if the session has ended.
  async function request(method, path, options) {
    if (!cookie) await login();
    let r = await send(method, path, options);
    if (r.status === 401 && r.json?.code !== 'IMPORT_PASSWORD_REQUIRED') {
      await login();
      r = await send(method, path, options);
    }
    if (r.status >= 300) {
      const why = typeof r.json?.error === 'string' ? r.json.error.slice(0, 300) : 'request failed';
      throw new ConnectorError(app, 'http', `${method} ${path}: ${r.status} ${why}`, r.status);
    }
    if (!r.json) throw new ConnectorError(app, 'bad_response', `${method} ${path}: not JSON`, r.status);
    return r.json;
  }

  // What the app says about itself. None of the apps reports a commit, so the fingerprint covers what it offers
  // (its analytics list), not its code. A change in code alone does not show.
  async function buildIdentity() {
    if (!spec.describe) return { app, fingerprint: null, verified: false, reason: 'the app reports no build' };
    const { analytics } = await request('GET', spec.describe);
    if (!Array.isArray(analytics)) throw new ConnectorError(app, 'bad_response', 'no analytics list');
    const offered = analytics.map((a) => ({ id: a.id, version: a.version ?? null, modes: a.modes ?? null }))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    return { app, fingerprint: sha256(offered), verified: false, reason: 'fingerprint of the analytics offered, not of the code' };
  }

  return { app, login, request, buildIdentity };
}

// VRR_<APP>_URL, VRR_<APP>_USER, VRR_<APP>_PASSWORD
function fromEnv(app, env = process.env) {
  const key = `VRR_${app.toUpperCase()}`;
  return connect(app, { baseUrl: env[`${key}_URL`], username: env[`${key}_USER`], password: env[`${key}_PASSWORD`] });
}

module.exports = { connect, fromEnv, ConnectorError };
