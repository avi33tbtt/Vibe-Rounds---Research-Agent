// Patterns app connector (PLAN §5.5, §5.6): elements, relationships and frequent chains in one batch.
// Groups under 5 patients are masked. A chain is a lead to look into, not a finding.
const { ConnectorError } = require('./base');
const { maskSmall } = require('../vendor/Vibe-Rounds---Patterns@1a58247/packages/core/elements/small-cells.js');

const fail = (code, message) => { throw new ConnectorError('patterns', code, message); };

async function batchId(conn, batch) {
  const { batches } = await conn.request('GET', '/api/batches');
  const found = batches.find((b) => b.name === batch);
  if (!found) fail('no_batch', `the app has no complete batch ${batch}`);
  return found.id;
}

// The app does its longer work as jobs.
async function job(conn, id, { waitMs = 300_000, everyMs = 250 } = {}) {
  const until = Date.now() + waitMs;
  for (;;) {
    const j = await conn.request('GET', `/api/jobs/${encodeURIComponent(id)}`);
    if (j.state === 'done') return j.result;
    if (j.state === 'failed' || j.state === 'cancelled') fail('job', `job ${j.state}`);
    if (Date.now() > until) fail('timeout', 'the job did not finish');
    await new Promise((ok) => setTimeout(ok, everyMs));
  }
}

async function elements(conn, batch) {
  const id = await batchId(conn, batch);
  const r = await conn.request('GET', `/api/batches/${id}/elements`);
  return {
    batch,
    elements: r.elements.map(({ system, code, meaning, kind, patients, records, dataPoints }) => maskSmall(
      { system, code, meaning, kind, patients, records, dataPoints })),
  };
}

// Which treatments follow which diagnoses in time. The app masks these counts itself.
async function relationships(conn, batch) {
  const id = await batchId(conn, batch);
  const { job: started } = await conn.request('POST', `/api/batches/${id}/population/treatment-pairs`, { body: {} });
  const { pairs } = await job(conn, started);
  return { batch, pairs };
}

async function frequentChains(conn, batch, { windowDays = 90 } = {}) {
  const id = await batchId(conn, batch);
  const { job: started } = await conn.request('POST', '/api/pattern-discover', { body: { batch: id, windowDays } });
  const { chains, limits } = await job(conn, started);
  return {
    batch, windowDays, limits,
    chains: chains.map(({ steps, patients }) => maskSmall({ steps, patients })),
  };
}

module.exports = { elements, relationships, frequentChains, batchId, job };
