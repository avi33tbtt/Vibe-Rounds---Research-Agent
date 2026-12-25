// The feasibility agent (PLAN §8): compares candidates on counts and availability, never on effects, and may
// propose an alternative. Thresholds come from the person asking, not from the model.
const { runAgent, say } = require('./loop');
const { CRITERIA, validDefinition, demoValues } = require('./cohort');
const { dimensions, thresholdProblems, worst } = require('../feasibility/assess');

const VERDICT = { oneOf: ['pass', 'weak', 'fail'] };
const NAMES = ['patient', 'variable', 'terminology', 'temporal', 'outcome', 'statistical', 'bias'];
const ASSESSED = { id: { number: true }, verdict: VERDICT, eligible: { count: true },
  dimensions: { object: Object.fromEntries(NAMES.map((n) => [n, VERDICT])) } };
const DEFINITION = { object: { ...CRITERIA, baselineDays: { number: true }, followUp: { object: { minDays: { number: true } } } } };

async function assessment(db, datasetId, definition, thresholds) {
  const found = await dimensions(db, datasetId, definition, thresholds);
  return { verdict: worst(Object.values(found).map((d) => d.status)), eligible: found.patient.numbers.eligible,
    dimensions: Object.fromEntries(NAMES.map((n) => [n, found[n].status])) };
}

const feasibilityRole = (datasetId, thresholds) => ({
  name: 'feasibility',
  task: `Choose the candidate the data support best. If all fail, you may assess an alternative definition; say what it
no longer answers. chosen is an id you have seen assessed, or 0 for none.`,
  maxSteps: 8,
  input: { object: { candidates: { max: 3, list: { object: { ...ASSESSED, title: { text: 200 }, definition: DEFINITION } } } } },
  output: { object: { chosen: { number: true }, why: { text: 1000 }, 'noLongerAnswers?': { text: 500 } } },
  tools: {
    assess_alternative: {
      about: 'Assesses a changed definition of one candidate. Returns it with a new id below zero.',
      args: { object: { candidate: { number: true }, definition: DEFINITION } },
      result: { object: ASSESSED },
      run: async (ctx, { candidate, definition }) => {
        if (!ctx.seen.input.some((c) => c.id === candidate)) throw say('no such candidate');
        await validDefinition(ctx.pool, definition);
        const id = -(Object.keys(ctx.seen.alternatives ||= {}).length + 1);
        const result = { id, ...await assessment(ctx.pool, datasetId, definition, thresholds) };
        ctx.seen.alternatives[id] = { candidateId: candidate, definition, verdict: result.verdict };
        return result;
      },
    },
  },
  check: (ctx, out) => {
    if (out.chosen === 0) return out;
    const alternative = ctx.seen.alternatives?.[out.chosen];
    const found = alternative || ctx.seen.input.find((c) => c.id === out.chosen);
    if (!found) throw say('choose an id you have seen assessed, or 0');
    if (found.verdict === 'fail') throw say('that one fails; choose another, or 0');
    if (alternative && !out.noLongerAnswers?.trim()) throw say('say what the alternative no longer answers');
    return { ...out, ...(alternative && { alternative }) };
  },
});

async function compareCandidates({ pool, model, studyId, userId, datasetId, thresholds }) {
  const problems = thresholdProblems(thresholds);
  if (problems.length) throw new Error(problems.join('; '));
  // The latest cohort of each candidate of this study, newest three.
  const rows = (await pool.query(
    `SELECT * FROM (SELECT DISTINCT ON (c.id) c.id, c.content->>'title' AS title, k.definition
       FROM candidate c JOIN candidate_cohort k ON k.candidate_id = c.id WHERE c.study_id = $1 AND c.executable
       ORDER BY c.id DESC, k.id DESC) x LIMIT 3`, [studyId])).rows;
  if (!rows.length) throw new Error('no candidate has a cohort definition yet');
  const candidates = [];
  for (const r of rows) {
    const definition = { baselineDays: 0, ...r.definition };
    candidates.push({ id: r.id, title: r.title, definition, ...await assessment(pool, datasetId, definition, thresholds) });
  }
  const role = feasibilityRole(datasetId, thresholds);
  // The check needs what was sent.
  const check = (ctx, out) => role.check({ ...ctx, seen: { ...ctx.seen, input: candidates } }, out);
  const tools = { assess_alternative: { ...role.tools.assess_alternative,
    run: (ctx, args) => { ctx.seen.input = candidates; return role.tools.assess_alternative.run(ctx, args); } } };
  const { output } = await runAgent({ pool, model, role: { ...role, tools, check }, studyId, userId, input: { candidates } });
  const chosen = output.alternative || candidates.find((c) => c.id === output.chosen);
  return {
    assessed: candidates.map(({ id, verdict, dimensions: d }) => ({ id, verdict, dimensions: d })),
    // The reason a candidate cannot be run is stated by code, not left to the model's wording.
    reasons: candidates.filter((c) => c.verdict === 'fail').map((c) => ({ candidateId: c.id,
      failed: NAMES.filter((n) => c.dimensions[n] === 'fail') })),
    chosen: chosen ? { candidateId: output.alternative?.candidateId ?? chosen.id, definition: chosen.definition,
      demoValues: demoValues(chosen.definition), alternative: Boolean(output.alternative) } : null,
    why: output.why, noLongerAnswers: output.noLongerAnswers || null, thresholds,
  };
}

module.exports = { compareCandidates };
