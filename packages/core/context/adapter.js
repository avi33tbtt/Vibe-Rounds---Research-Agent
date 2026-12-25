// The one way to reach patient records (PLAN §12): describe, count, snapshot. coverage is in quality.js.
const { withTransaction } = require('../../../db/pool');
const { sha256 } = require('../canonical');

const TYPES = new Set(['Patient', 'Condition', 'Observation', 'MedicationRequest', 'Procedure', 'Encounter']);
const ID = /^[A-Za-z0-9\-.]{1,64}$/;

// Independent of entry order and key order.
const hashResources = (resources) => sha256(resources.map((r) => [`${r.resourceType}/${r.id}`, sha256(r)])
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

function toRows(bundle) {
  if (bundle?.resourceType !== 'Bundle' || !Array.isArray(bundle.entry) || !bundle.entry.length) {
    throw new Error('expected a FHIR Bundle with entries');
  }
  const resources = bundle.entry.map((e) => e?.resource);
  const patients = new Set(resources.filter((r) => r?.resourceType === 'Patient').map((r) => r.id));
  const seen = new Set();
  const rows = resources.map((r, i) => {
    if (!r || !TYPES.has(r.resourceType)) throw new Error(`entry ${i}: unsupported resource type ${r?.resourceType}`);
    if (!ID.test(r.id || '')) throw new Error(`entry ${i}: missing or bad id`);
    const key = `${r.resourceType}/${r.id}`;
    if (seen.has(key)) throw new Error(`entry ${i}: duplicate ${key}`);
    seen.add(key);
    const patient = r.resourceType === 'Patient' ? r.id : /^Patient\/(.+)$/.exec(r.subject?.reference || '')?.[1];
    if (!patients.has(patient)) throw new Error(`entry ${i}: no patient in this bundle for ${key}`);
    return { resource_type: r.resourceType, resource_id: r.id, patient_id: patient, body: r };
  });
  return { rows, hash: hashResources(resources) };
}

// All or nothing.
async function importBundle(pool, name, bundle) {
  const { rows, hash } = toRows(bundle);
  return withTransaction(pool, async (client) => {
    const d = (await client.query('INSERT INTO dataset (name, snapshot_hash) VALUES ($1,$2) RETURNING *', [name, hash])).rows[0];
    for (let i = 0; i < rows.length; i += 5000) {
      await client.query(
        `INSERT INTO fhir_resource (dataset_id, resource_type, resource_id, patient_id, body)
         SELECT $1, x.resource_type, x.resource_id, x.patient_id, x.body
         FROM jsonb_to_recordset($2) AS x(resource_type text, resource_id text, patient_id text, body jsonb)`,
        [d.id, JSON.stringify(rows.slice(i, i + 5000))]);
    }
    return d;
  });
}

async function datasetRow(db, id) {
  const r = await db.query('SELECT * FROM dataset WHERE id = $1', [id]);
  if (!r.rows[0]) throw new Error('no such dataset');
  return r.rows[0];
}

const resources = async (db, id) => (await db.query(
  'SELECT body FROM fhir_resource WHERE dataset_id = $1 ORDER BY resource_type, resource_id', [id])).rows.map((r) => r.body);

// Resources and patients, overall or for one type and optionally one code.
async function count(db, id, { resourceType = null, system = null, code = null } = {}) {
  await datasetRow(db, id);
  const match = system || code ? JSON.stringify([{ ...(system && { system }), ...(code && { code }) }]) : null;
  const r = await db.query(
    `SELECT count(*)::int AS resources, count(DISTINCT patient_id)::int AS patients FROM fhir_resource
     WHERE dataset_id = $1 AND ($2::text IS NULL OR resource_type = $2)
       AND ($3::jsonb IS NULL OR coalesce(body->'code'->'coding', body->'medicationCodeableConcept'->'coding') @> $3)`,
    [id, resourceType, match]);
  return r.rows[0];
}

async function describe(db, id) {
  const d = await datasetRow(db, id);
  const types = await db.query(
    `SELECT resource_type AS "resourceType", count(*)::int AS resources, count(DISTINCT patient_id)::int AS patients
     FROM fhir_resource WHERE dataset_id = $1 GROUP BY 1 ORDER BY 1`, [id]);
  return { id: d.id, name: d.name, snapshot: d.snapshot_hash, types: types.rows };
}

// Recomputed from what is stored, so a changed row shows up.
async function snapshot(db, id) {
  const d = await datasetRow(db, id);
  const hash = hashResources(await resources(db, id));
  if (hash !== d.snapshot_hash) throw new Error('dataset no longer matches its import hash');
  return hash;
}

module.exports = { importBundle, describe, count, snapshot, resources, datasetRow };
