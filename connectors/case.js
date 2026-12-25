// Case app connector (PLAN §5.5, §5.6). One patient, one analytic. Everything it returns is about a patient:
// it is marked patient-level and must not reach a model (R8).
const { ConnectorError } = require('./base');

const MODES = new Set(['v2', 'v4']); // codes; codes with dates
const fail = (code, message) => { throw new ConnectorError('case', code, message); };

async function runCaseAnalytic(conn, { analytic, mode = 'v2', batchId, patientId }) {
  if (!/^[a-z0-9-]+$/.test(analytic || '')) fail('config', 'an analytic id is required');
  if (!MODES.has(mode)) fail('config', `mode ${mode} is not supported`);
  if (!/^[a-z0-9_]+$/.test(batchId || '') || !/^[A-Za-z0-9\-.]{1,64}$/.test(patientId || '')) {
    fail('config', 'batchId and patientId are required');
  }
  const { result } = await conn.request('POST', '/api/case-analytics/run', {
    body: { id: analytic, mode, cases: [`batch:${batchId}/${patientId}`] },
  });
  const cases = result?.scope?.cases;
  if (cases?.length !== 1 || cases[0] !== patientId) fail('scope', 'the app did not run on the patient asked for');
  if (!Array.isArray(result.sections)) fail('bad_response', 'no sections');
  return {
    patientLevel: true, analytic, mode: result.mode, batchId, patientId, asOf: result.scope.asOf ?? null,
    sections: result.sections.map(({ id, title, cols, rows }) => ({ id, title, cols, rows })),
  };
}

module.exports = { runCaseAnalytic };
