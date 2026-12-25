const { createApp } = require('./app');
const { createPool } = require('../../db/pool');

const port = Number(process.env.PORT) || 3000;
createApp({ pool: createPool() }).listen(port, () => console.log(`listening on ${port}`));
