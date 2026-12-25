// The context discovery agent (PLAN §6): finds what layers 1-4 hold for a question. Marketplace form text is
// not shown to the model (§13): a form is a handle and its kind. Layers 5 and 6 have their own agents.
const { search } = require('../context/search');
const { searchItems } = require('../context/forms');
const { say } = require('./loop');

const KINDS = ['form', 'questionnaire', 'rules', 'analytic', 'profile', 'template'];
const LAYERS = ['element', 'temporal', 'form', 'capability'];

const discoveryRole = {
  name: 'discovery',
  task: 'Find the elements, temporal windows, forms and capabilities that serve the question. Select only what a search returned.',
  maxSteps: 10,
  input: { object: { question: { text: 2000 } } },
  output: { object: { selected: { max: 30, list: { object: { ref: { code: true }, why: { text: 300 } } } } } },
  tools: {
    search_context: {
      about: 'Searches one layer for a word or code. An empty query lists all.',
      args: { object: { layer: { oneOf: LAYERS }, query: { text: 100 } } },
      result: { object: { hits: { max: 30, list: { object: { ref: { code: true }, 'title?': { text: 200 }, 'kind?': { oneOf: KINDS } } } } } },
      run: async (ctx, { layer, query }) => {
        if (layer === 'form') {
          return { hits: (await searchItems(ctx.pool, query)).slice(0, 30).map((f, i) => {
            const ref = Object.keys(ctx.seen).find((k) => ctx.seen[k].source === `${f.itemId}@${f.version}`) || `form-${Object.keys(ctx.seen).filter((k) => k.startsWith('form-')).length + 1}`;
            ctx.seen[ref] = { source: `${f.itemId}@${f.version}`, pinned: `form/${f.itemId}@${f.version}` };
            return { ref, ...(KINDS.includes(f.kind) && { kind: f.kind }) };
          }) };
        }
        return { hits: (await search(ctx.pool, layer, query)).slice(0, 30).map((h) => {
          ctx.seen[h.ref] = { pinned: h.ref };
          return { ref: h.ref, title: String(h.title).slice(0, 200) };
        }) };
      },
    },
  },
  check: (ctx, { selected }) => ({
    selected: selected.map(({ ref, why }) => {
      if (!Object.hasOwn(ctx.seen, ref)) throw say(`${ref.slice(0, 80)} was not returned by a search`);
      return { ref: ctx.seen[ref].pinned, why };
    }),
  }),
};

module.exports = { discoveryRole };
