// The parts of the Cohort app the connector uses, behaving as the real one does (seen at be88acb).
function fakeCohort() {
  const cohorts = [
    { id: 1, name: 'everyone', criteria_sql: null, population_scope: 'batch:b1', is_active: true },
    { id: 2, name: 'women', criteria_sql: 'x', population_scope: 'batch:b1', is_active: false },
  ];
  const activate = (id) => cohorts.forEach((c) => { c.is_active = c.id === id; });
  const common = { 1: 40, 2: 20 };
  const routes = {
    'GET /api/cohorts': () => [200, { cohorts }],
    'POST /api/cohorts': (body) => {
      const cohort = { id: cohorts.length + 1, criteria_sql: null, ...body };
      cohorts.push(cohort);
      activate(cohort.id);
      return [200, { cohort }];
    },
    'POST /api/analytics/catalog/run': (body) => {
      const cohort = cohorts.find((c) => c.id === body.cohortId) || cohorts.find((c) => c.is_active);
      const rows = [
        { code: 'common', display: 'Common', patients: common[cohort.id], records: 41, pct_of_patients: 80 },
        { code: 'rare', display: 'Rare', patients: 3, records: 3, pct_of_patients: 6 },
      ];
      return [200, {
        scope: { patients: 50, cohort: { id: cohort.id }, batches: [cohort.population_scope.slice(6)], asOf: '2024-06-16' },
        sections: [{ name: 'prevalence', columns: Object.keys(rows[0]), rows }],
      }];
    },
  };
  for (let id = 1; id <= 8; id += 1) {
    routes[`POST /api/cohorts/${id}/activate`] = () => { activate(id); return [200, {}]; };
    routes[`POST /api/cohorts/${id}/deactivate`] = () => { cohorts.find((c) => c.id === id).is_active = false; return [200, {}]; };
  }
  // Imports are kept by resource id, and the analytic then counts them, as the real app does.
  const batches = new Map();
  routes['POST /api/init-schema'] = () => [200, {}];
  routes['POST /api/import-fhir'] = ({ batchId, bundle }, req) => {
    if (req.headers['x-import-password'] !== 'import-password') return [401, { code: 'IMPORT_PASSWORD_REQUIRED' }];
    const held = batches.get(batchId) || new Map();
    batches.set(batchId, held);
    for (const { resource } of bundle.entry) held.set(`${resource.resourceType}/${resource.id}`, resource);
    const n = (type) => bundle.entry.filter((e) => e.resource.resourceType === type).length;
    return [200, { imported: {
      patients: n('Patient'), conditions: n('Condition'), observations: n('Observation'),
      medications: n('MedicationRequest'), skipped: 0,
    } }];
  };
  const seeded = routes['POST /api/analytics/catalog/run'];
  routes['POST /api/analytics/catalog/run'] = (body) => {
    const held = batches.get(body.batchId);
    if (!held) return seeded(body);
    const all = [...held.values()];
    const codes = new Map();
    for (const c of all.filter((r) => r.resourceType === 'Condition')) {
      const { code } = c.code.coding[0];
      codes.set(code, [...(codes.get(code) || []), c.subject.reference]);
    }
    const rows = [...codes].map(([code, who]) => ({ code, patients: new Set(who).size, records: who.length }));
    const patients = all.filter((r) => r.resourceType === 'Patient').length;
    return [200, {
      scope: { patients, cohort: { id: body.cohortId }, batches: [body.batchId] },
      sections: [{ name: 'prevalence', columns: ['code', 'patients', 'records'], rows }],
    }];
  };
  return { routes, batches, activate, setCommon: (id, n) => { common[id] = n; }, active: () => cohorts.find((c) => c.is_active)?.id };
}

module.exports = { fakeCohort };
