// Element, terminology and mapping registries. Every entry names its source (R10).
const { withTransaction } = require('../../../db/pool');
const { CODES, SYSTEMS } = require('./synthetic');

const DEMO_SOURCE = 'demo: VibeRounds-Clinical-Analytics-App terminology.js at b9f9963; not clinically reviewed';

// A change is a new version; old ones stay.
const registerElement = (pool, { elementId, name, resourceType, unit = null, source, codes }) =>
  withTransaction(pool, async (client) => {
    if (!codes?.length) throw new Error('an element needs at least one code');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`element:${elementId}`]);
    const { rows } = await client.query(
      `INSERT INTO element (element_id, version, name, resource_type, unit, source)
       SELECT $1, coalesce(max(version), 0) + 1, $2, $3, $4, $5 FROM element WHERE element_id = $1 RETURNING *`,
      [elementId, name, resourceType, unit, source]);
    for (const c of codes) {
      await client.query('INSERT INTO element_code (element_pk, system, code, display) VALUES ($1,$2,$3,$4)',
        [rows[0].id, c.system, c.code, c.display ?? null]);
    }
    return rows[0];
  });

const SELECT = `SELECT e.element_id AS "elementId", e.version, e.name, e.resource_type AS "resourceType", e.unit, e.source,
  (SELECT json_agg(json_build_object('system', c.system, 'code', c.code, 'display', c.display) ORDER BY c.system, c.code)
   FROM element_code c WHERE c.element_pk = e.id) AS codes FROM element e`;
const LATEST = 'e.version = (SELECT max(version) FROM element x WHERE x.element_id = e.element_id)';

// ref: 'id' (latest) or 'id@version'.
async function getElement(db, ref) {
  const [id, version] = String(ref).split('@');
  const r = await db.query(`${SELECT} WHERE e.element_id = $1 AND ${version ? 'e.version = $2' : LATEST}`,
    version ? [id, Number(version)] : [id]);
  if (!r.rows[0]) throw new Error(`no such element: ${ref}`);
  return r.rows[0];
}

// Latest versions whose id, name, code or code display contains the text.
const searchElements = async (db, query) => (await db.query(
  `${SELECT} WHERE ${LATEST} AND (strpos(lower(e.element_id || ' ' || e.name), lower($1)) > 0
     OR EXISTS (SELECT 1 FROM element_code c WHERE c.element_pk = e.id
                AND (c.code = $1 OR strpos(lower(coalesce(c.display, '')), lower($1)) > 0)))
   ORDER BY e.element_id`, [query])).rows;

const addMapping = (db, { from, to, source }) => db.query(
  'INSERT INTO code_mapping (from_system, from_code, to_system, to_code, source) VALUES ($1,$2,$3,$4,$5)',
  [from.system, from.code, to.system, to.code, source]);

// Which elements a code means: directly, or through one mapping step.
async function resolveCode(db, { system, code }) {
  const r = await db.query(
    `SELECT DISTINCT e.element_id AS "elementId", e.version, (c.system <> $1 OR c.code <> $2) AS mapped
     FROM element e JOIN element_code c ON c.element_pk = e.id
     WHERE ${LATEST} AND ((c.system = $1 AND c.code = $2) OR EXISTS (
       SELECT 1 FROM code_mapping m WHERE m.from_system = $1 AND m.from_code = $2
         AND m.to_system = c.system AND m.to_code = c.code))
     ORDER BY 1`, [system, code]);
  return r.rows;
}

// The demo elements behind the synthetic set. Safe to run twice.
async function seedDemoElements(pool) {
  const types = { t2dm: 'Condition', ckd: 'Condition', hypertension: 'Condition', metformin: 'MedicationRequest', losartan: 'MedicationRequest' };
  for (const [key, [system, code, display, unit]] of Object.entries(CODES)) {
    if ((await pool.query('SELECT 1 FROM element WHERE element_id = $1', [key])).rowCount) continue;
    await registerElement(pool, { elementId: key, name: display, resourceType: types[key] || 'Observation', unit,
      source: DEMO_SOURCE, codes: [{ system: SYSTEMS[system], code, display }] });
  }
}

module.exports = { registerElement, getElement, searchElements, addMapping, resolveCode, seedDemoElements };
