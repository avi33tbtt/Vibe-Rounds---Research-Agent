// The capability registry. Only an admin registers, approves or revokes (R1).
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { requireRole } = require('../auth');
const { act, read, idOf } = require('./http');
const registry = require('../../../packages/core/capability/registry');
const { runStaticGates } = require('../../../packages/core/capability/gates');
const { runValidationGate } = require('../../../packages/core/capability/validation');
const { approve, revoke } = require('../../../packages/core/capability/permission');
const { sandboxRunner } = require('../../../packages/core/runtime/sandbox');

const ROOT = path.join(__dirname, '../../..');

// The packages committed to this repository. Service capabilities need a connection to their app.
const committed = () => fs.readdirSync(path.join(ROOT, 'capabilities'))
  .map((dir) => path.join(ROOT, 'capabilities', dir, 'manifest.json'))
  .filter((file) => fs.existsSync(file))
  .map((file) => JSON.parse(fs.readFileSync(file, 'utf8')))
  .filter((m) => m.integration === 'package');

module.exports = ({ pool }) => {
  const r = express.Router();
  const admin = requireRole('admin');

  r.get('/capabilities', read, act(async () => (await pool.query(
    `SELECT c.id, c.capability_id AS "capabilityId", c.version, c.sha256, c.status, c.manifest,
            (SELECT coalesce(json_agg(g ORDER BY g.gate), '[]') FROM (SELECT DISTINCT ON (gate) gate, passed, detail
               FROM capability_gate WHERE capability_pk = c.id ORDER BY gate, id DESC) g) AS gates
     FROM capability c ORDER BY c.capability_id, c.id`)).rows));

  // Registers each committed package and runs its gates. Grants nothing: approval is a separate act.
  r.post('/capabilities/check', admin, act(async (req) => {
    const out = [];
    for (const manifest of committed()) {
      const row = await registry.index(pool, manifest);
      if (row.status !== 'discovered') continue;
      const gates = await runStaticGates(pool, row.id, { root: ROOT });
      if (gates.every((g) => g.passed)) {
        gates.push(await runValidationGate(pool, row.id, { root: ROOT, runner: sandboxRunner, userId: req.user.id }));
      }
      out.push({ capabilityId: row.capability_id, passed: gates.every((g) => g.passed) });
    }
    return out;
  }));

  // scope is what the admin was shown; it must be exactly what the manifest asks for.
  r.post('/capabilities/:id/approve', admin, act(async (req) => {
    await approve(pool, idOf(req.params.id), { userId: req.user.id, scope: req.body?.scope });
    return { ok: true };
  }));
  r.post('/capabilities/:id/revoke', admin, act(async (req) => {
    await revoke(pool, idOf(req.params.id), { userId: req.user.id, reason: String(req.body?.reason || '') });
    return { ok: true };
  }));
  return r;
};
