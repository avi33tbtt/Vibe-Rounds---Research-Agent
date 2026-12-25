const path = require('node:path');
const express = require('express');
const auth = require('./auth');
const { createModel } = require('../../packages/core/agents/model');

const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;
const WEB = path.join(__dirname, '../web/dist');
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'";

function createApp({ pool, allowPrivateFhir = false, secret = process.env.APP_SECRET, ask }) {
  const model = createModel({ pool, secret, ask });
  const app = express();
  app.disable('x-powered-by');
  // The built screens are public files with no data in them; everything under /api is audited.
  app.use(express.static(WEB, { setHeaders: (res) => res.set('Content-Security-Policy', CSP) }));
  app.use(auth.identifyAndAudit(pool));
  // Uploads have their own limit, applied in their route after the sign-in check.
  const small = express.json({ limit: '100kb' });
  app.use((req, res, next) => (req.method === 'POST' && /^\/api\/datasets\/?$/i.test(req.path) ? next() : small(req, res, next)));
  const failures = new Map(); // username -> { count, until }; in memory, per process

  app.get('/health', (req, res) => res.json({ ok: true }));

  app.post('/api/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'username and password required' });
    }
    const f = failures.get(username);
    if (f && f.count >= MAX_FAILURES && f.until > Date.now()) {
      return res.status(429).json({ error: 'too many attempts, try later' });
    }
    const session = await auth.login(pool, username, password);
    if (!session) {
      failures.set(username, { count: (f && f.until > Date.now() ? f.count : 0) + 1, until: Date.now() + LOCK_MS });
      return res.status(401).json({ error: 'wrong username or password' });
    }
    failures.delete(username);
    res.cookie(auth.COOKIE, session.token, auth.cookieOptions()).json(session.user);
  });

  app.post('/api/logout', auth.requireRole(), async (req, res) => {
    await auth.logout(pool, req);
    res.clearCookie(auth.COOKIE).json({ ok: true });
  });

  app.get('/api/me', auth.requireRole(), (req, res) => res.json(req.user));

  app.get('/api/audit', auth.requireRole('admin'), async (req, res) => {
    const r = await pool.query('SELECT a.*, u.username FROM audit_log a LEFT JOIN app_user u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 200');
    res.json(r.rows);
  });

  app.use('/api', require('./routes/studies')({ pool }));
  app.use('/api', require('./routes/context')({ pool }));
  app.use('/api', require('./routes/plan')({ pool }));
  app.use('/api', require('./routes/runs')({ pool }));
  app.use('/api', require('./routes/capabilities')({ pool }));
  app.use('/api', require('./routes/admin')({ pool }));
  app.use('/api', require('./routes/ai')({ pool, model, secret }));
  app.use('/api', require('./routes/agents')({ pool, model }));
  app.use('/api', require('./routes/auto')({ pool, model }));
  app.use('/api', require('./routes/dossier')({ pool }));
  app.use('/api', require('./routes/terminology')({ pool }));
  app.use('/api', require('./routes/data')({ pool, allowPrivateFhir }));

  app.use((err, req, res, next) => {
    const status = err.status && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'internal error' : status === 413 ? 'the file is too large' : 'bad request' });
  });
  return app;
}

module.exports = { createApp };
