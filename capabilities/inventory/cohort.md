# Cohort app analytics inventory (C1)

Source: `avi33tbtt/VibeRounds-Clinical-Analytics-App` at `b9f9963`. Full list with ids, inputs, modes and
output columns: [cohort.json](cohort.json).

Observed by running the app on synthetic data (300 patients, seed 7) with default arguments and no active
cohort. Other arguments may give other columns.

- **68 catalog analytics**, run with `POST /api/analytics/catalog/run` (`id`, `mode` V1–V5, `args`, batch, `cohortId`).
- **Patient-level by default: `medication_adherence`** (its `sample` section returns `patient_id`). The other 67 returned aggregates.
- **`drilldown: true` adds patient ids** to sections that support it. A connector must never send it.
- **Small cells are not all masked**, so this engine must mask them itself before a model sees anything (R8).
- Always send `cohortId`; otherwise the latest active cohort applies (PLAN §5.7).

Outside the catalog and not inventoried here: pathways, pattern builder, patient explorer, custom SQL analytics,
demographics and concept lists. `/api/explorer/patient*` and `/api/pathways/patients` are patient-level by design.
