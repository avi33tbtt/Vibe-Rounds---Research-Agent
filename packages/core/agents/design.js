// Study design and methodology agents (PLAN §6): up to three candidates, then the methods of each.
const { runAgent, say } = require('./loop');
const { search, get } = require('../context/search');

const DESIGNS = ['retrospective_cohort', 'case_control', 'cross_sectional', 'prospective_cohort', 'interventional'];
const LINES = ['exposures', 'outcomes', 'include', 'exclude', 'limitations', 'requiredData'];
const TEXTS = ['population', 'followUp', 'analysisPlan'];
const HEAD = { object: { title: { text: 200 }, design: { oneOf: DESIGNS }, rationale: { text: 1000 } } };
const METHODS = { object: Object.fromEntries([...TEXTS, ...LINES].map((k) => [k, { text: 1500 }])) };
const lines = (s) => s.split('\n').map((l) => l.trim()).filter(Boolean);

const designRole = {
  name: 'design',
  task: 'Propose one to three candidate designs that could answer the question from recorded data, or say which would need new data.',
  maxSteps: 5,
  input: { object: { question: { text: 2000 }, gaps: { max: 8, list: { text: 500 } } } },
  output: { object: { candidates: { max: 3, list: HEAD } } },
  tools: {
    previous_studies: {
      about: 'Approved studies here whose title or question holds the text. An empty query lists all.',
      args: { object: { query: { text: 100 } } },
      result: { object: { studies: { max: 10, list: { object: { question: { text: 1000 }, design: { text: 500 } } } } } },
      run: async (ctx, { query }) => {
        const hits = (await search(ctx.pool, 'knowledge', query)).filter((h) => h.ref.startsWith('knowledge/study-'));
        const studies = [];
        for (const h of hits.reverse()) {
          const found = await get(ctx.pool, h.ref);
          if (found.study_id === ctx.studyId || studies.length >= 10) continue;
          studies.push({ question: found.content.question.slice(0, 1000), design: found.content.design.slice(0, 500) });
        }
        return { studies };
      },
    },
  },
  check: (ctx, out) => {
    if (!out.candidates.length) throw say('give at least one candidate');
    return out;
  },
};

const methodologyRole = {
  name: 'methodology',
  task: `Give the methods of one candidate design. Lists take one item per line. exclude may be empty.
Do not state codes or thresholds. Say in limitations that observational data do not show cause.`,
  maxSteps: 3,
  input: { object: { question: { text: 2000 }, candidate: HEAD } },
  output: METHODS,
  tools: {},
  check: (ctx, out) => {
    for (const k of [...TEXTS, ...LINES]) if (k !== 'exclude' && !lines(out[k]).length) throw say(`${k} is empty`);
    return out;
  },
};

async function designCandidates({ pool, model, studyId, userId, question, gaps = [] }) {
  const run = async (role, input) => (await runAgent({ pool, model, role, studyId, userId, input })).output;
  const { candidates } = await run(designRole, { question, gaps });
  const out = [];
  for (const candidate of candidates) {
    const methods = await run(methodologyRole, { question, candidate });
    const content = { ...candidate, question, ...methods, ...Object.fromEntries(LINES.map((k) => [k, lines(methods[k])])) };
    const { design, ...rest } = content;
    out.push((await pool.query('INSERT INTO candidate (study_id, design, content) VALUES ($1,$2,$3) RETURNING id, design, executable, content',
      [studyId, design, JSON.stringify(rest)])).rows[0]);
  }
  return out;
}

module.exports = { designCandidates, designRole, methodologyRole, DESIGNS };
