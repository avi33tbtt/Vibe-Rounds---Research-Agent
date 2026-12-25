// Suggests wording for the text parts of a protocol. A suggestion changes nothing until a user accepts it.
// Codes, cohort definitions and thresholds are not suggested: they need a named source (R10).
const { say } = require('./loop');

const PARTS = ['question', 'rationale', 'design', 'population', 'followUp', 'analysisPlan',
  'exposures', 'outcomes', 'include', 'exclude', 'limitations', 'requiredData'];

const PART = { object: { part: { oneOf: PARTS }, value: { text: 3000 } } };

const advisor = {
  name: 'advisor',
  task: `Suggest wording for protocol parts as asked. List parts take one item per line. If the protocol is empty, suggest every part.
Do not state codes, thresholds or findings of published work. Say in limitations that the data are observational.`,
  maxSteps: 3,
  input: { object: { title: { text: 200 }, request: { text: 1000 }, protocol: { list: PART, max: PARTS.length } } },
  output: { object: { suggestions: { max: PARTS.length, list: PART } } },
  tools: {},
  check: (ctx, output) => {
    const parts = output.suggestions.map((s) => s.part);
    if (!parts.length || new Set(parts).size !== parts.length) throw say('give at least one part, each only once');
    return output;
  },
};

// Protocol content <-> the parts the advisor works with.
function partsOf(content) {
  if (!content) return [];
  const all = { ...content, ...content.eligibility };
  return PARTS.filter((p) => all[p]?.length).map((p) => ({ part: p, value: [].concat(all[p]).join('\n') }));
}

const LISTS = ['exposures', 'outcomes', 'include', 'exclude', 'limitations', 'requiredData'];

// The latest content with the accepted values laid over it.
function merge(content = {}, values) {
  const out = { ...content, eligibility: { include: [], exclude: [], ...content.eligibility } };
  for (const [part, value] of Object.entries(values)) {
    if (!PARTS.includes(part) || typeof value !== 'string') throw new Error(`not a part that can be accepted: ${part}`);
    const v = LISTS.includes(part) ? value.split('\n').map((l) => l.trim()).filter(Boolean) : value.trim();
    if (part === 'include' || part === 'exclude') out.eligibility[part] = v;
    else out[part] = v;
  }
  return out;
}

module.exports = { advisor, partsOf, merge, PARTS };
