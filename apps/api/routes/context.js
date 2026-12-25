// Datasets, what the Marketplace items can do on one, and one patient's view. Patient-level answers go only to
// signed-in users and never to a model (R8).
const express = require('express');
const { act, read, idOf, found } = require('./http');
const { resolve } = require('../../../packages/core/context/resolver');
const { quality } = require('../../../packages/core/context/quality');
const { patientView } = require('../../../packages/core/context/patient-view');

module.exports = ({ pool }) => {
  const r = express.Router();
  const rows = async (sql, params) => (await pool.query(sql, params)).rows;
  const dataset = async (req) => {
    const id = idOf(req.params.id);
    found((await rows('SELECT 1 FROM dataset WHERE id = $1', [id]))[0], 'dataset');
    return id;
  };

  r.get('/datasets', read, act(() => rows(
    `SELECT d.id, d.name, d.imported_at AS "importedAt", d.snapshot_hash AS snapshot,
            (SELECT count(DISTINCT patient_id)::int FROM fhir_resource f WHERE f.dataset_id = d.id) AS patients
     FROM dataset d ORDER BY d.id DESC`)));

  // Without asOf, dates are judged against the day the batch was imported.
  r.get('/datasets/:id/quality', read, act(async (req) => {
    const id = await dataset(req);
    const asOf = String(req.query.asOf || (await rows(
      "SELECT to_char(imported_at, 'YYYY-MM-DD') AS d FROM dataset WHERE id = $1", [id]))[0].d);
    return { asOf, ...await quality(pool, id, { asOf }) };
  }));

  r.get('/datasets/:id/context', read, act(async (req) => resolve(pool, { datasetId: await dataset(req) })));

  r.get('/datasets/:id/patients', read, act(async (req) => (await rows(
    `SELECT DISTINCT patient_id AS id FROM fhir_resource WHERE dataset_id = $1
       AND strpos(patient_id, $2) > 0 ORDER BY 1 LIMIT 50`,
    [await dataset(req), String(req.query.q || '')])).map((p) => p.id)));

  r.get('/datasets/:id/patients/:patient', read, act(async (req) => {
    const { role, itemId } = req.query;
    const item = role && itemId ? { role: String(role), itemId: String(itemId) } : null;
    return patientView(pool, { datasetId: await dataset(req), patientId: req.params.patient, item });
  }));
  return r;
};
