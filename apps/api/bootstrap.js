// What a fresh deployment needs before serving: the tables, and a first admin from the environment.
// An existing user is never changed, so ADMIN_PASSWORD can be removed after the first start.
const { migrate } = require('../../db/migrate');
const { createUser } = require('./auth');

async function bootstrap(pool, env = process.env) {
  await migrate(pool);
  const { ADMIN_USERNAME: username, ADMIN_PASSWORD: password } = env;
  if (!username || !password) return null;
  if ((await pool.query('SELECT 1 FROM app_user WHERE username = $1', [username])).rowCount) return null;
  return createUser(pool, { username, password, role: 'admin' });
}

module.exports = { bootstrap };
