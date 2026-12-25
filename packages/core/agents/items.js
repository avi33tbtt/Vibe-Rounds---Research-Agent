// The agent that searches and selects indexed Marketplace items (PLAN §19, §13).
// No text written in an item reaches the model: not titles, ids, labels or descriptions. An item is shown as
// a handle, its role and status, whether it is ready, and codes of known systems (with our registry's names).
const { currentItems, ROLES } = require('../context/content');
const { resolve } = require('../context/resolver');
const { resolveCode } = require('../context/terminology');
const { say } = require('./loop');

const SYSTEMS = { 'http://loinc.org': 'loinc', 'http://snomed.info/sct': 'snomed',
  'http://hl7.org/fhir/sid/icd-10': 'icd10', 'http://www.nlm.nih.gov/research/umls/rxnorm': 'rxnorm' };
const CODE = /^[A-Z]?\d[\d.-]{0,19}$/i; // a code, which cannot hold a sentence
const handle = (i) => `item-${i.id}`;

async function codesOf(db, itemPk) {
  const { rows } = await db.query('SELECT DISTINCT system, code FROM content_variable WHERE item_pk = $1 AND reason IS NULL ORDER BY code', [itemPk]);
  const out = [];
  for (const v of rows.filter((r) => Object.hasOwn(SYSTEMS, r.system) && CODE.test(r.code)).slice(0, 20)) {
    const [element] = await resolveCode(db, v);
    const named = element && (await db.query('SELECT name FROM element WHERE element_id = $1 AND version = $2',
      [element.elementId, element.version])).rows[0];
    out.push({ system: SYSTEMS[v.system], code: v.code, ...(named && { name: named.name.slice(0, 100) }) });
  }
  return out;
}

const itemRole = (datasetId) => ({
  name: 'context',
  task: 'Find the Marketplace items that serve the research question. Select only items a search returned that are not blocked.',
  maxSteps: 8,
  input: { object: { question: { text: 2000 } } },
  output: { object: { selected: { max: 20, list: { object: { ref: { code: true }, why: { text: 300 } } } } } },
  tools: {
    search_items: {
      about: 'Items whose title or id holds any of the words. An empty query lists all.',
      args: { object: { query: { text: 100 }, 'role?': { oneOf: ROLES } } },
      result: { object: { found: { number: true }, items: { max: 25, list: { object: {
        ref: { code: true }, role: { oneOf: ROLES }, draft: { flag: true }, readiness: { oneOf: ['ready', 'partial', 'blocked'] },
        codes: { list: { object: { system: { code: true }, code: { code: true }, 'name?': { text: 100 } } } },
      } } } } },
      run: async (ctx, { query, role }) => {
        const words = query.toLowerCase().split(/\s+/).filter(Boolean);
        const readiness = await resolve(ctx.pool, { datasetId });
        const all = (await currentItems(ctx.pool)).filter((i) => i.usable && (!role || i.role === role)
          && (!words.length || words.some((w) => `${i.title} ${i.itemId}`.toLowerCase().includes(w))));
        const items = [];
        for (const i of all.slice(0, 25)) {
          const status = readiness.find((r) => r.sha256 === i.sha256 && r.role === i.role)?.status || 'blocked';
          ctx.seen[handle(i)] = { itemId: i.itemId, version: i.version, role: i.role, sha256: i.sha256, readiness: status };
          items.push({ ref: handle(i), role: i.role, draft: i.draft, readiness: status, codes: await codesOf(ctx.pool, i.id) });
        }
        return { found: all.length, items };
      },
    },
  },
  // The answer is pinned from the index, not from what the model wrote.
  check: (ctx, { selected }) => ({
    selected: selected.map(({ ref, why }) => {
      const item = Object.hasOwn(ctx.seen, ref) && ctx.seen[ref];
      if (!item) throw say(`${ref.slice(0, 40)} was not returned by a search`);
      if (item.readiness === 'blocked') throw say(`${ref} is blocked`);
      return { ref, why, ...item };
    }),
  }),
});

module.exports = { itemRole };
