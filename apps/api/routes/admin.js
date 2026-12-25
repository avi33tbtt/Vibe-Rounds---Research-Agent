// Users and the database. Admin only.
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { requireRole, createUser } = require('../auth');
const { act, idOf, found, Refused } = require('./http');
const { migrate } = require('../../../db/migrate');

const DIR = path.join(__dirname, '../../../db/migrations');
const ROLES = ['admin', 'researcher', 'reviewer'];

module.exports = ({ pool }) => {
  const r = express.Router();
  const admin = requireRole('admin');
  const rows = async (sql, params) => (await pool.query(sql, params)).rows;
  const status = async () => {
    const applied = (await rows('SELECT name FROM schema_migration ORDER BY name')).map((m) => m.name);
    const all = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql'));
    return { connected: true, applied: applied.length, pending: all.filter((f) => !applied.includes(f)).sort() };
  };

  r.get('/users', admin, act(() => rows(
    'SELECT id, username, role, disabled, created_at AS "createdAt" FROM app_user ORDER BY id')));

  r.post('/users', admin, act(async (req) => {
    const { username, password, role } = req.body || {};
    if (typeof username !== 'string' || !username.trim() || username.length > 100) throw new Refused(400, 'a username is required');
    if (!ROLES.includes(role)) throw new Refused(400, 'choose a role');
    return createUser(pool, { username: username.trim(), password, role });
  }));

  // Users are never deleted: the audit log and approvals point at them.
  r.post('/users/:id', admin, act(async (req) => {
    const id = idOf(req.params.id);
    const disabled = req.body?.disabled;
    if (typeof disabled !== 'boolean') throw new Refused(400, 'say whether the user is disabled');
    if (id === req.user.id) throw new Refused(400, 'you cannot disable yourself');
    const row = found((await rows('UPDATE app_user SET disabled = $2 WHERE id = $1 RETURNING id, username, disabled',
      [id, disabled]))[0], 'user');
    if (disabled) await pool.query('DELETE FROM session WHERE user_id = $1', [id]);
    return row;
  }));

  r.get('/database', admin, act(status));
  r.post('/database/initialise', admin, act(async () => ({ ran: await migrate(pool), ...await status() })));
  return r;
};
