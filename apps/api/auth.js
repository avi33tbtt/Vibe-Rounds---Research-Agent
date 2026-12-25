const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const { promisify } = require('node:util');

const scryptAsync = promisify(scrypt);
const COOKIE = 'vrr_session';
const SESSION_HOURS = 8;
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 32);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

async function checkPassword(password, stored) {
  const [salt, key] = stored.split(':');
  const actual = await scryptAsync(password, Buffer.from(salt, 'hex'), 32);
  return timingSafeEqual(actual, Buffer.from(key, 'hex'));
}

async function createUser(db, { username, password, role }) {
  if (!username || typeof password !== 'string' || password.length < 10) {
    throw new Error('username and a password of at least 10 characters are required');
  }
  const r = await db.query(
    'INSERT INTO app_user (username, password_hash, role) VALUES ($1,$2,$3) RETURNING id, username, role',
    [username, await hashPassword(password), role]);
  return r.rows[0];
}

const readToken = (req) => new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(req.headers.cookie || '')?.[1];

// Sets req.user (or null) and writes the audit row before any route runs.
// If the row cannot be written the request fails, so nothing happens unrecorded.
const identifyAndAudit = (pool) => async (req, res, next) => {
  const token = readToken(req);
  req.user = null;
  if (token) {
    const r = await pool.query(
      `SELECT u.id, u.username, u.role FROM session s JOIN app_user u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND NOT u.disabled`, [sha256(token)]);
    req.user = r.rows[0] || null;
  }
  await pool.query('INSERT INTO audit_log (user_id, method, path) VALUES ($1,$2,$3)',
    [req.user?.id ?? null, req.method, req.path.slice(0, 500)]);
  next();
};

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'sign in required' });
  if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'not allowed' });
  next();
};

async function login(pool, username, password) {
  const r = await pool.query('SELECT * FROM app_user WHERE username = $1 AND NOT disabled', [username]);
  const user = r.rows[0];
  if (!user || !(await checkPassword(password, user.password_hash))) return null;
  const token = randomBytes(32).toString('hex');
  await pool.query(
    'INSERT INTO session (token_hash, user_id, expires_at) VALUES ($1,$2, now() + make_interval(hours => $3))',
    [sha256(token), user.id, SESSION_HOURS]);
  return { token, user: { id: user.id, username: user.username, role: user.role } };
}

const logout = (pool, req) => pool.query('DELETE FROM session WHERE token_hash = $1', [sha256(readToken(req) || '')]);

const cookieOptions = () => ({
  httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production',
  maxAge: SESSION_HOURS * 3600 * 1000,
});

module.exports = { COOKIE, createUser, identifyAndAudit, requireRole, login, logout, cookieOptions };
