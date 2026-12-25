// The parts of the Cohort app the connector uses, behaving as the real one does (seen at be88acb).
function fakeCohort() {
  const cohorts = [
    { id: 1, name: 'everyone', criteria_sql: null, population_scope: 'batch:b1', is_active: true },
    { id: 2, name: 'women', criteria_sql: 'x', population_scope: 'batch:b1', is_active: false },
  ];
  const activate = (id) => cohorts.forEach((c) => { c.is_active = c.id === id; });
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
        { code: 'common', display: 'Common', patients: cohort.id === 2 ? 20 : 40, records: 41, pct_of_patients: 80 },
        { code: 'rare', display: 'Rare', patients: 3, records: 3, pct_of_patients: 6 },
      ];
      return [200, {
        scope: { patients: 50, cohort: { id: cohort.id }, batches: [cohort.population_scope.slice(6)], asOf: '2024-06-16' },
        sections: [{ name: 'prevalence', columns: Object.keys(rows[0]), rows }],
      }];
    },
  };
  for (let id = 1; id <= 5; id += 1) {
    routes[`POST /api/cohorts/${id}/activate`] = () => { activate(id); return [200, {}]; };
    routes[`POST /api/cohorts/${id}/deactivate`] = () => { cohorts.find((c) => c.id === id).is_active = false; return [200, {}]; };
  }
  return { routes, activate, active: () => cohorts.find((c) => c.is_active)?.id };
}

module.exports = { fakeCohort };
