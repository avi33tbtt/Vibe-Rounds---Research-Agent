// The knowledge and research gap agents (PLAN §6). Both work only from claims already tied to sources.
// Established findings stay published evidence; gaps become the system's own hypotheses (R6).
const { addClaim, addHypothesis } = require('../knowledge/knowledge');
const { unsupported } = require('./literature');
const { say } = require('./loop');

const CLAIM = { object: { id: { number: true }, text: { text: 500 }, passage: { text: 800 } } };
const IDS = { list: { number: true }, max: 10 };
const item = (key) => ({ max: 8, list: { object: { [key]: { text: 500 }, claims: IDS } } });

// The study's published claims, each with one of its sources.
async function publishedClaims(db, studyId) {
  return (await db.query(
    `SELECT DISTINCT ON (c.id) c.id, c.text, s.passage FROM claim c JOIN claim_source s ON s.claim_id = c.id
     WHERE c.study_id = $1 AND c.label = 'published_evidence' ORDER BY c.id, s.reference_id LIMIT 40`, [studyId])).rows;
}

// The claims an item rests on, which must be ones it was given.
async function basis(ctx, ids) {
  const given = await publishedClaims(ctx.pool, ctx.studyId);
  const used = [...new Set(ids)].map((id) => given.find((c) => c.id === id) || null);
  if (!used.length || used.includes(null)) throw say('each item must rest on claim ids you were given');
  return used;
}

async function sourcesOf(db, claims) {
  const { rows } = await db.query(
    'SELECT DISTINCT ON (reference_id) reference_id AS "referenceId", passage FROM claim_source WHERE claim_id = ANY($1) ORDER BY reference_id, claim_id',
    [claims.map((c) => c.id)]);
  return rows;
}

const knowledgeRole = {
  name: 'knowledge',
  task: 'From the claims, list what is established and which questions remain unresolved, citing claim ids.',
  maxSteps: 3,
  input: { object: { question: { text: 2000 }, claims: { list: CLAIM, max: 40 } } },
  output: { object: { established: item('text'), unresolved: item('question') } },
  tools: {},
  check: async (ctx, { established, unresolved }) => {
    const checked = [];
    for (const f of established) {
      const used = await basis(ctx, f.claims);
      const extra = unsupported(f.text, used.map((c) => c.passage).join(' '));
      if (extra.length) throw say(`${extra[0]} is not in the cited passages`);
      checked.push({ ...f, used });
    }
    for (const q of unresolved) await basis(ctx, q.claims);
    const out = [];
    for (const { used, ...f } of checked) {
      const claim = await addClaim(ctx.pool, { studyId: ctx.studyId, label: 'published_evidence', text: f.text,
        sources: await sourcesOf(ctx.pool, used) });
      out.push({ claimId: claim.id, ...f });
    }
    return { established: out, unresolved };
  },
};

const gapRole = {
  name: 'gap',
  task: 'From the claims and unresolved questions, propose research gaps, each with one testable hypothesis, citing claim ids. They are proposals, not findings.',
  maxSteps: 3,
  input: { object: { question: { text: 2000 }, claims: { list: CLAIM, max: 40 }, unresolved: { list: { text: 500 }, max: 8 } } },
  output: { object: { gaps: { max: 5, list: { object: { gap: { text: 500 }, hypothesis: { text: 500 }, claims: IDS } } } } },
  tools: {},
  check: async (ctx, { gaps }) => {
    const checked = [];
    for (const g of gaps) checked.push({ ...g, used: await basis(ctx, g.claims) });
    const out = [];
    for (const { used, ...g } of checked) {
      const hypothesis = await addHypothesis(ctx.pool, { studyId: ctx.studyId, text: g.hypothesis, userId: ctx.userId });
      await addClaim(ctx.pool, { studyId: ctx.studyId, label: 'hypothesis', text: g.hypothesis, sources: await sourcesOf(ctx.pool, used) });
      out.push({ hypothesisId: hypothesis.id, ...g });
    }
    return { gaps: out };
  },
};

module.exports = { knowledgeRole, gapRole, publishedClaims };
