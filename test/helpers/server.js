// The real app on a throwaway database, with one user of each role signed in.
const { createApp } = require('../../apps/api/app');
const { createUser } = require('../../apps/api/auth');
const { freshDb } = require('./db');

async function serve(t, { pool, ...options } = {}) {
  const db = pool || await freshDb(t);
  const server = createApp({ pool: db, ...options }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const signIn = async (role) => {
    const username = `ui-${role}`;
    await createUser(db, { username, role, password: 'correct-horse-1' });
    const login = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password: 'correct-horse-1' }) });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    return async (path, body, method = body === undefined ? 'GET' : 'POST') => {
      const res = await fetch(`${base}/api${path}`, { method, headers: { cookie, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: res.status, body: await res.json().catch(() => null) };
    };
  };
  return { pool: db, base, signIn };
}

module.exports = { serve };
