// Contextual forms registry (layer 3). Items are data: never code, never instructions.
const { withTransaction } = require('../../../db/pool');

const LOINC = 'http://loinc.org';

// Every coded thing anywhere in the item: FHIR {system, code} pairs, and the Cohort module's loinc / rxnorm fields.
function codesOf(body) {
  const found = new Map();
  const add = (system, code) => found.set(`${system}|${code}`, { system, code });
  const walk = (v) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    if (typeof v.system === 'string' && typeof v.code === 'string' && !v.system.includes('unitsofmeasure')) add(v.system, v.code);
    if (typeof v.loinc === 'string') add(LOINC, v.loinc);
    if (Array.isArray(v.rxnorm)) v.rxnorm.forEach((c) => add('RxNorm', String(c)));
    Object.values(v).forEach(walk);
  };
  walk(body);
  return [...found.values()].sort((a, b) => (`${a.system}|${a.code}` < `${b.system}|${b.code}` ? -1 : 1));
}

// All or nothing. The same id@version with other bytes is refused.
const registerItems = (pool, items) => withTransaction(pool, async (client) => {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('context_item'))");
  let added = 0;
  for (const i of items) {
    const old = (await client.query('SELECT sha256 FROM context_item WHERE item_id = $1 AND version = $2',
      [i.itemId, i.version])).rows[0];
    if (old && old.sha256 !== i.sha256) throw new Error(`${i.itemId}@${i.version} changed without a new version`);
    if (old) continue;
    await client.query(
      `INSERT INTO context_item (item_id, version, kind, title, status, path, sha256, body, codes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [i.itemId, i.version, i.kind, i.title, i.status, i.path, i.sha256, JSON.stringify(i.body), JSON.stringify(codesOf(i.body))]);
    added++;
  }
  return { added, total: items.length };
});

const SELECT = 'SELECT item_id AS "itemId", version, kind, title, status, path, sha256, codes';
const LATEST = 't.id = (SELECT max(id) FROM context_item x WHERE x.item_id = t.item_id)';

// ref: 'id' (latest read) or 'id@version'.
async function getItem(db, ref) {
  const [id, version] = String(ref).split('@');
  const r = await db.query(`${SELECT}, body FROM context_item t WHERE t.item_id = $1 AND ${version ? 't.version = $2' : LATEST}`,
    version ? [id, version] : [id]);
  if (!r.rows[0]) throw new Error(`no such context item: ${ref}`);
  return r.rows[0];
}

const searchItems = async (db, query) => (await db.query(
  `${SELECT} FROM context_item t WHERE ${LATEST} AND (strpos(lower(t.item_id || ' ' || t.title || ' ' || t.kind), lower($1)) > 0
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(t.codes) c WHERE c->>'code' = $1))
   ORDER BY t.item_id`, [query])).rows;

module.exports = { registerItems, getItem, searchItems, codesOf };
