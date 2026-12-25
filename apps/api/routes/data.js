// Data batches: upload and delete. Synthetic data only (R9). The list is in context.js.
const express = require('express');
const { act, write, idOf, found, Refused } = require('./http');
const { importBundle } = require('../../../packages/core/context/adapter');
const { generate } = require('../../../packages/core/context/synthetic');
const { seedDemoElements } = require('../../../packages/core/context/terminology');

const LIMIT = '25mb';

// A Bundle, an array of resources, one resource, or NDJSON with one resource per line.
function toBundle(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch {
    parsed = text.split('\n').filter((l) => l.trim()).map((line, i) => {
      try { return JSON.parse(line); } catch { throw new Refused(400, `line ${i + 1} is not JSON`); }
    });
  }
  if (parsed?.resourceType === 'Bundle') return parsed;
  return { resourceType: 'Bundle', type: 'collection', entry: [].concat(parsed).map((resource) => ({ resource })) };
}

const RANGES = { patients: [1, 5000], years: [1, 10], seed: [0, 2147483647] };

const whole = (body, key) => {
  const [min, max] = RANGES[key];
  if (!Number.isInteger(body[key]) || body[key] < min || body[key] > max) {
    throw new Refused(400, `${key} must be a whole number from ${min} to ${max}`);
  }
  return body[key];
};

const batchName = (v) => {
  if (typeof v !== 'string' || !v.trim() || v.length > 100) throw new Refused(400, 'a batch name of up to 100 characters is required');
  return v.trim();
};

module.exports = ({ pool }) => {
  const r = express.Router();

  // The large body is read only after the user is known to be allowed to send it.
  r.post('/datasets', write, express.json({ limit: LIMIT }), act(async (req) => {
    const { name, text, synthetic } = req.body || {};
    if (synthetic !== true) throw new Refused(400, 'confirm that the data is synthetic; real patient data is not accepted');
    if (typeof text !== 'string' || !text.trim()) throw new Refused(400, 'the file is empty');
    return importBundle(pool, batchName(name), toBundle(text));
  }));

  r.post('/datasets/synthetic', write, act(async (req) => {
    const body = req.body || {};
    const options = { patients: whole(body, 'patients'), years: whole(body, 'years'), seed: whole(body, 'seed') };
    const name = batchName(body.name);
    // The demo definitions the generated codes belong to, so a protocol can name them.
    await seedDemoElements(pool);
    return importBundle(pool, name, generate(options));
  }));

  r.delete('/datasets/:id', write, act(async (req) => {
    const gone = await pool.query('DELETE FROM dataset WHERE id = $1 RETURNING id, name', [idOf(req.params.id)]);
    return found(gone.rows[0], 'dataset');
  }));
  return r;
};
module.exports.batchName = batchName;
