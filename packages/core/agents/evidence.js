// The evidence agent (PLAN §6, §7): strength, limitations and comparison with the saved literature. Code sets
// the strength and the fixed limitations; the agent words findings from cited figures only (R2, R6, R7).
const { runAgent, say } = require('./loop');
const { runFacts, traceable, notCausal, FACTS } = require('./facts');
const { publishedClaims } = require('./knowledge');
const { addClaim } = require('../knowledge/knowledge');

const RELATIONS = ['consistent', 'different', 'not_comparable'];
const FIXED_LIMITS = [
  'Observational data: an association seen here is not proof of cause.',
  'Synthetic data only: nothing here describes real patients or is clinically reviewed.',
];

// A demo rule, not a grading standard: observational synthetic data is never rated above "limited".
const strengthOf = (checks) => (checks.every((c) => c.status === 'met') ? 'limited' : 'very_limited');

async function reportOf(db, runId, kind) {
  return (await db.query('SELECT content FROM agent_report WHERE run_id = $1 AND kind = $2 ORDER BY id DESC LIMIT 1',
    [runId, kind])).rows[0]?.content;
}

const evidenceRole = (facts, claims) => ({
  name: 'evidence',
  task: `State what the figures show, their limitations, and how each published claim compares. Each finding and
comparison lists the figure ids it cites. Write no number that those figures or the claim's passage do not hold.`,
  maxSteps: 5,
  input: { object: { strength: { oneOf: ['limited', 'very_limited'] }, facts: FACTS, statistics: { text: 1500 },
    claims: { max: 40, list: { object: { id: { number: true }, text: { text: 500 }, passage: { text: 800 } } } } } },
  output: { object: {
    findings: { max: 8, list: { object: { text: { text: 500 }, facts: { max: 20, list: { code: true } } } } },
    comparisons: { max: 10, list: { object: { claim: { number: true }, relation: { oneOf: RELATIONS }, note: { text: 500 },
      facts: { max: 20, list: { code: true } } } } },
    limitations: { max: 8, list: { text: 500 } },
  } },
  tools: {},
  check: (ctx, out) => {
    const cited = (ids) => ids.map((id) => facts.find((f) => f.id === id) || (() => { throw say(`there is no figure ${id.slice(0, 20)}`); })());
    const words = (text, ids, passage) => { traceable(text, cited(ids), passage); notCausal(text); };
    if (!out.findings.length) throw say('give at least one finding');
    for (const f of out.findings) {
      if (!f.facts.length) throw say('each finding must cite figures');
      words(f.text, f.facts);
    }
    for (const c of out.comparisons) {
      const claim = claims.find((x) => x.id === c.claim);
      if (!claim) throw say('compare only claim ids you were given');
      words(c.note, c.facts, claim.passage);
    }
    for (const text of out.limitations) words(text, []);
    return out;
  },
});

async function reviewEvidence({ pool, model, studyId, userId, runId }) {
  const run = await runFacts(pool, runId, studyId);
  const statistics = await reportOf(pool, runId, 'statistics');
  if (!statistics) throw new Error('the statistical review of this run comes first');
  const claims = await publishedClaims(pool, studyId);
  const strength = strengthOf(statistics.checks);
  const { output } = await runAgent({ pool, model, role: evidenceRole(run.facts, claims), studyId, userId,
    input: { strength, facts: run.facts, statistics: statistics.summary, claims } });
  const findings = [];
  for (const f of output.findings) {
    const claim = await addClaim(pool, { studyId, label: 'dataset_finding', text: f.text });
    findings.push({ claimId: claim.id, ...f, figures: f.facts.map((id) => run.facts.find((x) => x.id === id)) });
  }
  const content = {
    strength, findings,
    comparisons: output.comparisons,
    ...(!claims.length && { literature: 'No published claim was saved for this study, so nothing was compared.' }),
    limitations: [...FIXED_LIMITS, ...output.limitations],
  };
  await pool.query("INSERT INTO agent_report (run_id, kind, content) VALUES ($1,'evidence',$2)", [runId, JSON.stringify(content)]);
  return content;
}

module.exports = { reviewEvidence, reportOf, strengthOf };
