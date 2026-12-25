// The literature agent (PLAN §6, §14). It searches, saves and states what an abstract says. A claim is kept
// only with a saved reference and a passage found word for word in the retrieved abstract (R6).
const { searchLiterature, saveReference } = require('../knowledge/literature');
const { addClaim } = require('../knowledge/knowledge');
const { say } = require('./loop');

const squash = (s) => s.replace(/\s+/g, ' ').trim();
// Every number in the statement must be in the text it rests on (R2).
const numbersIn = (s) => String(s).match(/\d+(?:[.,]\d+)*/g) || [];
const unsupported = (text, basis) => numbersIn(text).filter((n) => !numbersIn(basis).includes(n));

const RECORD = { object: { ref: { text: 220 }, title: { text: 500 }, year: { text: 4 }, abstract: { text: 1500 } } };

const literatureRole = (options) => ({
  name: 'literature',
  task: `Find published work on the question. Save what you use. Then state what the saved abstracts say, each claim with
a passage copied exactly from that abstract. Only abstracts are read. Claim nothing an abstract does not say.`,
  maxSteps: 10,
  input: { object: { question: { text: 2000 } } },
  output: { object: { claims: { max: 15, list: { object: { ref: { text: 220 }, passage: { text: 800 }, text: { text: 500 } } } } } },
  tools: {
    search_literature: {
      about: 'Searches Europe PMC.',
      args: { object: { query: { text: 300 } } },
      result: { object: { records: { max: 10, list: RECORD } } },
      run: async (ctx, { query }) => {
        const found = await searchLiterature(ctx.pool, query, options);
        const records = found.map((r) => ({ ref: r.pmid || r.doi, title: r.title, year: r.year, abstract: r.abstract.slice(0, 1500) }));
        for (const r of found) ctx.seen[r.pmid || r.doi] = { pmid: r.pmid, doi: r.doi, query };
        return { records };
      },
    },
    save_reference: {
      about: 'Saves one record a search returned, by its ref.',
      args: { object: { ref: { text: 220 } } },
      result: { object: { saved: { flag: true } } },
      run: async (ctx, { ref }) => {
        const hit = Object.hasOwn(ctx.seen, ref) && ctx.seen[ref];
        if (!hit) throw say('no search returned that ref');
        hit.saved = await saveReference(ctx.pool, { studyId: ctx.studyId, ...hit }, options);
        return { saved: true };
      },
    },
  },
  // All claims are checked before any is written.
  check: async (ctx, { claims }) => {
    const checked = claims.map((c) => {
      const saved = Object.hasOwn(ctx.seen, c.ref) && ctx.seen[c.ref].saved;
      if (!saved) throw say(`${c.ref} has not been saved`);
      const passage = squash(c.passage);
      if (passage.length < 20 || !squash(saved.abstract).includes(passage)) throw say(`the passage for ${c.ref} is not in its abstract`);
      const extra = unsupported(c.text, passage);
      if (extra.length) throw say(`${extra[0]} is not in the passage for ${c.ref}`);
      return { ...c, passage, referenceId: saved.id };
    });
    const out = [];
    for (const c of checked) {
      const claim = await addClaim(ctx.pool, { studyId: ctx.studyId, label: 'published_evidence', text: c.text,
        sources: [{ referenceId: c.referenceId, passage: c.passage }] });
      out.push({ claimId: claim.id, ...c });
    }
    return { claims: out };
  },
});

module.exports = { literatureRole, unsupported };
