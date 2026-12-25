// The discovery and hypothesis agent (PLAN §6): further patterns and questions worth a study of their own.
// Everything it adds is exploratory, kept as a proposed hypothesis, and never written into the protocol (R5, R6).
const { runAgent, say } = require('./loop');
const { runFacts, traceable, notCausal, FACTS } = require('./facts');
const { reportOf } = require('./evidence');
const { addHypothesis, addClaim } = require('../knowledge/knowledge');

const exploreRole = (facts) => ({
  name: 'exploration',
  task: `Propose further hypotheses and questions these figures raise. They are untested and exploratory. Each cites
the figure ids it starts from. Write no number those figures do not hold.`,
  maxSteps: 4,
  input: { object: { facts: FACTS, statistics: { text: 1500 }, known: { max: 40, list: { text: 500 } } } },
  output: { object: {
    hypotheses: { max: 5, list: { object: { text: { text: 500 }, facts: { max: 20, list: { code: true } } } } },
    questions: { max: 5, list: { text: 500 } },
  } },
  tools: {},
  check: (ctx, out) => {
    for (const h of out.hypotheses) {
      const cited = h.facts.map((id) => facts.find((f) => f.id === id));
      if (cited.includes(undefined)) throw say('cite only figure ids you were given');
      traceable(h.text, cited);
      notCausal(h.text);
    }
    for (const q of out.questions) { traceable(q, []); notCausal(q); }
    return out;
  },
});

async function reviewDiscovery({ pool, model, studyId, userId, runId }) {
  const run = await runFacts(pool, runId, studyId);
  const statistics = await reportOf(pool, runId, 'statistics');
  if (!statistics) throw new Error('the statistical review of this run comes first');
  const known = (await pool.query('SELECT text FROM hypothesis WHERE study_id = $1 ORDER BY id LIMIT 40', [studyId])).rows.map((r) => r.text);
  const { output } = await runAgent({ pool, model, role: exploreRole(run.facts), studyId, userId,
    input: { facts: run.facts, statistics: statistics.summary, known } });
  const hypotheses = [];
  for (const h of output.hypotheses) {
    if (known.includes(h.text)) continue;
    const row = await addHypothesis(pool, { studyId, text: h.text, userId });
    await addClaim(pool, { studyId, label: 'hypothesis', text: h.text });
    hypotheses.push({ hypothesisId: row.id, exploratory: true, ...h });
  }
  // The statistical agent's suggested runs were never executed; they belong with the open questions.
  const content = { hypotheses, questions: [...output.questions, ...(statistics.exploratory || [])] };
  await pool.query("INSERT INTO agent_report (run_id, kind, content) VALUES ($1,'discovery',$2)", [runId, JSON.stringify(content)]);
  return content;
}

module.exports = { reviewDiscovery };
