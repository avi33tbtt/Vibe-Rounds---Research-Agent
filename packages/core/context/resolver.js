// Is each content item ready, partial or blocked on a dataset (PLAN §19)? An analytic counts only when an
// approved, executable capability provides it (R1). Every gap is listed; nothing is dropped.
const { currentItems } = require('./content');
const { resolveCode } = require('./terminology');
const { resources, datasetRow } = require('./adapter');
const { codingOf } = require('./quality');

// "package/<capability id>", or "<app>/<analytic id>" for a service capability bound to an app.
async function approved(db) {
  const { rows } = await db.query(
    `SELECT DISTINCT ON (capability_id) capability_id, version, sha256, manifest FROM capability
     WHERE status = 'executable' ORDER BY capability_id, id DESC`);
  return new Map(rows.map((c) => [c.manifest.integration === 'service'
    ? `${c.manifest.binding.connector}/${c.manifest.binding.operation}` : `package/${c.capability_id}`,
  { capability: c.capability_id, version: c.version, checksum: c.sha256,
    app: c.manifest.binding.connector, operation: c.manifest.binding.operation, manifest: c.manifest }]));
}

// code key -> the units it is recorded with in the dataset.
async function recorded(db, datasetId) {
  await datasetRow(db, datasetId);
  const found = new Map();
  for (const r of await resources(db, datasetId)) {
    for (const c of (r.code || r.medicationCodeableConcept)?.coding || [codingOf(r)].filter(Boolean)) {
      const key = `${c.system}|${c.code}`;
      const units = found.get(key) || found.set(key, new Set()).get(key);
      const unit = r.valueQuantity?.unit || r.valueQuantity?.code;
      if (unit) units.add(unit);
    }
  }
  return found;
}

// The codes that mean the same as this one: itself, and any code of an element it resolves to.
async function meanings(db, v) {
  const keys = [`${v.system}|${v.code}`];
  for (const e of await resolveCode(db, v)) {
    const { rows } = await db.query(
      `SELECT c.system, c.code FROM element_code c JOIN element e ON e.id = c.element_pk
       WHERE e.element_id = $1 AND e.version = $2`, [e.elementId, e.version]);
    keys.push(...rows.map((c) => `${c.system}|${c.code}`));
  }
  return keys;
}

function statusOf({ analytics, provided, fields, present, gaps }) {
  if (analytics && !provided) return 'blocked';
  if (fields && !present) return 'blocked';
  return gaps.length ? 'partial' : 'ready';
}

async function resolve(db, { datasetId }) {
  const have = await approved(db);
  const data = await recorded(db, datasetId);
  const items = await currentItems(db);
  const modules = new Set(items.filter((i) => i.usable && ['disease-module', 'profile'].includes(i.role)).map((i) => i.itemId));
  const out = [];
  for (const item of items) {
    const needs = (await db.query('SELECT * FROM content_needs WHERE item_pk = $1', [item.id])).rows[0];
    const result = { itemId: item.itemId, version: item.version, role: item.role, list: item.list,
      sha256: item.sha256, draft: item.draft, capabilities: [], gaps: [] };
    out.push(result);
    const block = (reason) => { result.status = 'blocked'; result.gaps.push({ reason }); };
    if (!needs) { block('its needs have not been read'); continue; }
    if (needs.reason) { block(needs.reason); continue; }

    for (const a of needs.analytics) {
      const found = have.get(`${a.app}/${a.id}`);
      if (found) { const { manifest, ...cap } = found; result.capabilities.push(cap); }
      else result.gaps.push({ analytic: `${a.app}/${a.id}`, reason: 'no approved capability' });
    }
    for (const m of needs.modules) if (!modules.has(m)) result.gaps.push({ module: m, reason: 'not in the Marketplace' });

    const fields = (await db.query('SELECT * FROM content_variable WHERE item_pk = $1 ORDER BY field, code', [item.id])).rows;
    let present = 0;
    for (const v of fields) {
      if (v.reason) { result.gaps.push({ field: v.field, reason: v.reason }); continue; }
      const units = (await meanings(db, v)).map((k) => data.get(k)).filter(Boolean);
      const gap = (reason) => result.gaps.push({ field: v.field, code: `${v.system}|${v.code}`, reason });
      if (!units.length) gap('not recorded in the dataset');
      else if (v.unit && !units.some((u) => u.has(v.unit))) gap(`not recorded in ${v.unit}`);
      else present += 1;
    }
    result.status = statusOf({ analytics: needs.analytics.length, provided: result.capabilities.length,
      fields: fields.length, present, gaps: result.gaps });
  }
  return out;
}

module.exports = { resolve, meanings, approved };
