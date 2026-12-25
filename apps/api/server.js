const { createApp } = require('./app');
const { bootstrap } = require('./bootstrap');
const { createPool } = require('../../db/pool');

const port = Number(process.env.PORT) || 3000;
const pool = createPool();
bootstrap(pool)
  .then((admin) => {
    if (admin) console.log(`created first admin: ${admin.username}`);
    createApp({ pool }).listen(port, () => console.log(`listening on ${port}`));
  })
  .catch((err) => {
    console.error(`startup failed: ${err.message}`);
    process.exit(1);
  });
