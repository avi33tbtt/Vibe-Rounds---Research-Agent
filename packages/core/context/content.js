// The content index (PLAN §19): what each Marketplace item is, and whether the engine can read it.
// Nothing is dropped: an item the engine cannot use is listed with the reason.
const { withTransaction } = require('../../../db/pool');

const text = (v) => typeof v === 'string' && v !== '';

// role -> what its format must look like.
const FORMATS = {
  template: (b) => text(b.key) && Array.isArray(b.steps),
  profile: (b) => text(b.key) && text(b.template),
  'disease-module': (b) => /^vibe-rounds-disease-module\/[12]$/.test(b.schema),
  'disease-rules': (b) => b.schema === 'vibe-cohort-rules/1',
  'form-package': (b) => b.format === 'vcei-package/1',
  form: (b) => b.resourceType === 'Questionnaire',
  'form-rules': (b) => b.resourceType === 'PlanDefinition',
  analytic: (b) => b.format === 'vcei-analytic/1',
  capability: (b) => b.format === 'vrr-capability/1',
  'emr-form': (b) => b.format === 'vcei-form/1' && Array.isArray(b.sections),
};

// file: { list, path, role, sha256, bytes: Buffer }, pkg: the manifest of the form package it belongs to.
function describeItem({ list, path, role, sha256, bytes }, pkg) {
  let body = null;
  try { body = JSON.parse(bytes); } catch { /* reported below */ }
  const object = body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  let reason = null;
  if (!Object.hasOwn(FORMATS, role)) reason = `unknown role: ${role}`;
  else if (!object) reason = 'not a JSON object';
  else if (!FORMATS[role](object)) reason = `unknown format for role ${role}`;
  const b = object || {};
  const itemId = [b.capability_id, b.id, b.key].find(text) || path;
  const status = String(b.status || pkg?.status || 'unknown');
  return {
    list, path, role, sha256, itemId, status, reason,
    // A file with no version of its own takes its package's; failing that, its checksum.
    version: String(b.version || pkg?.version || sha256.slice(0, 12)),
    title: String(b.title || b.name || itemId),
    draft: status !== 'active',
    usable: reason === null,
    body: object,
  };
}

const COLUMNS = ['list', 'path', 'item_id', 'version', 'role', 'sha256', 'title', 'status', 'draft', 'usable', 'reason', 'body'];

// All or nothing. The same role, id and version with other bytes is refused.
const indexItems = (pool, items) => withTransaction(pool, async (client) => {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('content_item'))");
  const ids = [];
  let added = 0;
  for (const i of items) {
    const changed = await client.query(
      'SELECT 1 FROM content_item WHERE list = $1 AND role = $2 AND item_id = $3 AND version = $4 AND sha256 <> $5 AND usable',
      [i.list, i.role, i.itemId, i.version, i.sha256]);
    // A file without a version is versioned by its checksum, so this only catches a declared version.
    if (i.usable && changed.rowCount) throw new Error(`${i.itemId}@${i.version} changed without a new version`);
    const old = await client.query('SELECT id FROM content_item WHERE list = $1 AND path = $2 AND sha256 = $3', [i.list, i.path, i.sha256]);
    if (old.rows[0]) { ids.push(old.rows[0].id); continue; }
    const values = COLUMNS.map((c) => (c === 'item_id' ? i.itemId : c === 'body' ? i.body && JSON.stringify(i.body) : i[c]));
    const r = await client.query(
      `INSERT INTO content_item (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map((_, n) => `$${n + 1}`).join(', ')}) RETURNING id`, values);
    ids.push(r.rows[0].id);
    added += 1;
  }
  await client.query('INSERT INTO content_sync (items) VALUES ($1)', [ids]);
  return { added, total: items.length, unusable: items.filter((i) => !i.usable).length };
});

// The items of the latest sync.
const currentItems = async (db) => (await db.query(
  `SELECT id, list, path, item_id AS "itemId", version, role, sha256, title, status, draft, usable, reason, body
   FROM content_item WHERE id = ANY((SELECT items FROM content_sync ORDER BY id DESC LIMIT 1)::int[])
   ORDER BY list, path`)).rows;

module.exports = { describeItem, indexItems, currentItems, ROLES: Object.keys(FORMATS) };
