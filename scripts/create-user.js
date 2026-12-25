// Usage: VRR_PASSWORD=... node scripts/create-user.js <username> <admin|researcher|reviewer>
const { createPool } = require('../db/pool');
const { createUser } = require('../apps/api/auth');

const [username, role] = process.argv.slice(2);
const pool = createPool();
createUser(pool, { username, role, password: process.env.VRR_PASSWORD })
  .then((u) => console.log(`created ${u.username} (${u.role})`))
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => pool.end());
