// Cohort/phenotyping and temporal agents (PLAN §6). The first chooses elements and criteria, the second the
// time windows. Code checks the definition and does every count.
const { runAgent, say } = require('./loop');
const { searchElements } = require('../context/terminology');
const { definitionProblems, loadElements, cohortCounts } = require('../feasibility/cohort');

const OP = { oneOf: ['<', '<=', '>', '>='] };
const CRITERION = { object: { element: { code: true }, 'op?': OP, 'value?': { number: true } } };
const CRITERIA = {
  index: { code: true },
  include: { max: 10, list: CRITERION },
  exclude: { max: 10, list: CRITERION },
  'age?': { object: { 'min?': { number: true }, 'max?': { number: true } } },
  exposure: CRITERION,
  outcome: { object: { element: { code: true }, kind: { oneOf: ['decline', 'threshold', 'occurrence'] },
    'percent?': { number: true }, 'op?': OP, 'value?': { number: true } } },
};
const CANDIDATE = { object: Object.fromEntries(['title', 'population', 'followUp', 'exposures', 'outcomes', 'include', 'exclude']
  .map((k) => [k, { text: 1500 }])) };
const COUNT = { count: true };
const counts = (...keys) => ({ object: Object.fromEntries(keys.map((k) => [k, COUNT])) });
const COUNTS = { object: { patients: COUNT, withIndex: COUNT, eligible: COUNT, followedUp: COUNT,
  exposure: counts('exposed', 'unexposed', 'unknown'), outcome: counts('atRisk', 'measurable', 'events') } };

// A definition a model wrote: well formed, and naming only elements that exist, pinned by version.
async function validDefinition(db, definition) {
  const problems = definitionProblems(definition);
  if (problems.length) throw say(problems.join('; ').slice(0, 300));
  try { await loadElements(db, definition); } catch (err) { throw say(err.message); }
  return definition;
}

const describeCandidate = (c) => Object.fromEntries(Object.keys(CANDIDATE.object)
  .map((k) => [k, [].concat(c[k] ?? '').join('\n')]));

const cohortRole = (datasetId) => ({
  name: 'cohort',
  task: 'Turn the candidate into a cohort definition over registered elements, written as "id@version". A threshold needs op and value.',
  maxSteps: 8,
  input: { object: { candidate: CANDIDATE } },
  output: { object: CRITERIA },
  tools: {
    list_elements: {
      about: 'Registered elements whose name or code holds the text. An empty query lists all.',
      args: { object: { query: { text: 100 } } },
      result: { object: { elements: { max: 50, list: { object: { ref: { code: true }, name: { text: 200 }, type: { code: true }, unit: { text: 40 } } } } } },
      run: async (ctx, { query }) => ({ elements: (await searchElements(ctx.pool, query)).slice(0, 50)
        .map((e) => ({ ref: `${e.elementId}@${e.version}`, name: e.name.slice(0, 200), type: e.resourceType, unit: e.unit || '' })) }),
    },
    count_cohort: {
      about: 'Masked counts for a definition, before any follow-up requirement.',
      args: { object: CRITERIA },
      result: COUNTS,
      run: async (ctx, args) => cohortCounts(ctx.pool, datasetId, await validDefinition(ctx.pool, { ...args, followUp: { minDays: 1 } })),
    },
  },
  check: async (ctx, out) => {
    await validDefinition(ctx.pool, { ...out, followUp: { minDays: 1 } });
    return out;
  },
});

const temporalRole = {
  name: 'temporal',
  task: 'Choose the baseline window after the index event and the minimum follow-up, both in days, for this candidate.',
  maxSteps: 3,
  input: { object: { candidate: CANDIDATE } },
  output: { object: { baselineDays: { number: true }, minDays: { number: true }, why: { text: 500 } } },
  tools: {},
  check: (ctx, out) => {
    const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
    if (!whole(out.baselineDays, 0, 3650) || !whole(out.minDays, 1, 36500)) throw say('days must be whole numbers in range');
    return out;
  },
};

// Every number the model chose, by name.
function demoValues(d) {
  const out = ['followUp.minDays', 'baselineDays'];
  for (const k of ['include', 'exclude']) d[k].forEach((c, i) => { if (c.value !== undefined) out.push(`${k}[${i}].value`); });
  if (d.age) out.push('age');
  if (d.exposure.value !== undefined) out.push('exposure.value');
  for (const k of ['percent', 'value']) if (d.outcome[k] !== undefined) out.push(`outcome.${k}`);
  return out;
}

async function defineCohort({ pool, model, studyId, userId, datasetId, candidateId }) {
  const row = (await pool.query('SELECT * FROM candidate WHERE id = $1 AND study_id = $2', [candidateId, studyId])).rows[0];
  if (!row) throw new Error('no such candidate in this study');
  if (!row.executable) throw new Error('this design is not executable, so it has no cohort definition');
  const input = { candidate: describeCandidate(row.content) };
  const run = async (role) => (await runAgent({ pool, model, role, studyId, userId, input })).output;
  const criteria = await run(cohortRole(datasetId));
  const time = await run(temporalRole);
  const definition = await validDefinition(pool, { ...criteria, baselineDays: time.baselineDays, followUp: { minDays: time.minDays } });
  return (await pool.query('INSERT INTO candidate_cohort (candidate_id, definition, demo_values) VALUES ($1,$2,$3) RETURNING *',
    [candidateId, JSON.stringify(definition), JSON.stringify(demoValues(definition))])).rows[0];
}

module.exports = { defineCohort, cohortRole, temporalRole, validDefinition, demoValues, CRITERIA };
