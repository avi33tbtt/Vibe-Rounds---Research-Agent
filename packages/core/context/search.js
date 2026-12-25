// One search(layer, query) and get(ref) over the six context layers (PLAN §4).
// Patient data is offered only as descriptions and masked counts, never rows (R8).
const terminology = require('./terminology');
const temporal = require('./temporal');
const forms = require('./forms');
const adapter = require('./adapter');

const has = (text, query) => String(text).toLowerCase().includes(String(query).toLowerCase());
const mask = (n) => (n > 0 && n < 5 ? null : n); // null: under 5, not shown

const rows = async (db, sql, params = []) => (await db.query(sql, params)).rows;

const hit = (layer, id, version, title, extra = {}) => ({ layer, ref: `${layer}/${id}@${version}`, title, ...extra });

// Layer 6: stored study knowledge. A row never changes meaning, so its version is 1; protocols have real versions.
const KNOWLEDGE = [
  ['reference', 'SELECT id, 1 AS version, title AS text, study_id, pmid, doi, query, retrieved_on FROM reference'],
  ['hypothesis', 'SELECT id, 1 AS version, text, study_id, status FROM hypothesis'],
  ['claim', 'SELECT id, 1 AS version, text, study_id, label FROM claim'],
  ['protocol', `SELECT study_id AS id, version, content::text AS text, study_id, content, hash FROM protocol_version`],
  // Previous studies: only versions a user approved.
  ['study', `SELECT s.id, v.version, s.title || ': ' || (v.content->>'question') AS text, s.id AS study_id, v.content, v.hash
     FROM study s JOIN protocol_version v ON v.study_id = s.id JOIN approval a ON a.version_id = v.id`],
  ['template', `SELECT id, 1 AS version, title AS text, item_id, sha256, draft, body FROM content_item
     WHERE role = 'template' AND usable AND id = ANY((SELECT items FROM content_sync ORDER BY id DESC LIMIT 1)::int[])`],
];

const executable = `SELECT DISTINCT ON (capability_id, version) capability_id, version, sha256, manifest
  FROM capability WHERE status = 'executable' ORDER BY capability_id, version, id DESC`;

const LAYERS = {
  element: {
    search: async (db, q) => (await terminology.searchElements(db, q)).map((e) => hit('element', e.elementId, e.version, e.name)),
    get: (db, id, version) => terminology.getElement(db, `${id}@${version}`),
  },
  temporal: {
    search: async (db, q) => (await temporal.searchContexts(db, q)).map((c) => hit('temporal', c.contextId, c.version, c.name)),
    get: (db, id, version) => temporal.getContext(db, `${id}@${version}`),
  },
  form: {
    search: async (db, q) => (await forms.searchItems(db, q))
      .map((i) => hit('form', i.itemId, i.version, i.title, { kind: i.kind, status: i.status })),
    get: (db, id, version) => forms.getItem(db, `${id}@${version}`),
  },
  capability: {
    search: async (db, q) => (await rows(db, executable))
      .filter((c) => has(`${c.capability_id} ${c.manifest.name} ${c.manifest.category}`, q))
      .map((c) => hit('capability', c.capability_id, c.version, c.manifest.name)),
    get: async (db, id, version) => (await rows(db, `SELECT * FROM (${executable}) c WHERE capability_id = $1 AND version = $2`,
      [id, version]))[0],
  },
  data: {
    search: async (db, q) => (await rows(db, 'SELECT id, name, snapshot_hash FROM dataset ORDER BY id'))
      .filter((d) => has(d.name, q)).map((d) => hit('data', d.id, d.snapshot_hash.slice(0, 12), d.name)),
    get: async (db, id, version) => {
      if (!/^\d+$/.test(id)) return undefined;
      const d = await adapter.describe(db, Number(id));
      if (d.snapshot.slice(0, 12) !== version) return undefined;
      return { ...d, types: d.types.map((t) => ({ ...t, resources: mask(t.resources), patients: mask(t.patients) })) };
    },
  },
  knowledge: {
    search: async (db, q) => {
      const found = [];
      for (const [type, sql] of KNOWLEDGE) {
        for (const r of await rows(db, `${sql} ORDER BY id, version`)) {
          if (has(r.text, q)) found.push(hit('knowledge', `${type}-${r.id}`, r.version, r.text.slice(0, 120)));
        }
      }
      return found;
    },
    get: async (db, id, version) => {
      const [, type, n] = /^([a-z]+)-(\d+)$/.exec(id) || [];
      const sql = KNOWLEDGE.find(([t]) => t === type)?.[1];
      if (!sql || !/^\d+$/.test(version)) return undefined;
      return (await rows(db, `SELECT * FROM (${sql}) k WHERE id = $1 AND version = $2`, [n, version]))[0];
    },
  },
};

async function search(db, layer, query) {
  if (!Object.hasOwn(LAYERS, layer)) throw new Error(`unknown layer: ${layer}`);
  if (typeof query !== 'string') throw new Error('query must be text');
  return LAYERS[layer].search(db, query);
}

// ref: 'layer/id@version', as search returns it. The version is required: what is used in a study is pinned.
async function get(db, ref) {
  const [, layer, id, version] = /^([a-z]+)\/([^@/]+)@([^@]+)$/.exec(ref) || [];
  if (!Object.hasOwn(LAYERS, layer || '')) throw new Error(`bad ref: ${ref}`);
  const found = await LAYERS[layer].get(db, id, version);
  if (!found) throw new Error(`no such item: ${ref}`);
  return found;
}

module.exports = { search, get, LAYERS: Object.keys(LAYERS) };
