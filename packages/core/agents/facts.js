// The figures of one finished run as a flat list, each with an id an agent can cite. All were computed and
// masked by code (R2, R8). A number in an agent's text must be one of the figures it cites.
const { runLog } = require('../execution/executor');
const { say } = require('./loop');

const COUNTS = /(^|\.)(patients|events|female|notFollowedLongEnough|exposureUnknown|outcomeNotMeasurable|notAtRisk)$/;
const HIDDEN = /^(n|patients|events|count|records|censored|atRisk)$/i; // counts inside an analysis output

const FACT = (f) => ({ object: { id: { code: true }, name: { text: 200 },
  value: COUNTS.test(f.name) ? { count: true } : { number: true } } });
const FACTS = { max: 200, list: FACT };

function leaves(value, name, out, skip) {
  if (value === null || value === '<5' || typeof value === 'number') out.push({ name, value });
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) if (!skip?.test(k)) leaves(v, `${name}.${k}`, out, skip);
  }
  return out;
}

async function runFacts(db, runId, studyId) {
  const log = await runLog(db, runId);
  if (log.status !== 'succeeded') throw new Error(`the run is ${log.status}, not finished`);
  const version = (await db.query('SELECT study_id, content FROM protocol_version WHERE id = $1', [log.versionId])).rows[0];
  if (version.study_id !== studyId) throw new Error('that run is not of this study');
  const done = new Map(log.steps.filter((s) => s.status === 'succeeded').map((s) => [s.name, s.detail]));
  const out = [];
  for (const kind of ['descriptive', 'comparative', 'missingness']) leaves(done.get(kind)?.data, kind, out);
  for (const s of done.get('sensitivity')?.data || []) leaves(s.comparative, `sensitivity.${s.name}`, out);
  const { cohort } = version.content;
  leaves(cohort.followUp.minDays, 'definition.minFollowUpDays', out);
  if (cohort.outcome.percent !== undefined) leaves(cohort.outcome.percent, 'definition.declinePercent', out);
  const analyses = log.steps.length && version.content.analyses || [];
  for (const [i, a] of analyses.entries()) {
    const outputs = done.get(`analysis_${i + 1}`)?.outputs || {};
    for (const k of ['test', 'fit']) leaves(outputs[k] ?? null, `analysis.${a.capability}.${k}`, out, HIDDEN);
  }
  const facts = out.slice(0, 200).map((f, i) => ({ id: `f${i + 1}`, name: f.name.slice(0, 200), value: f.value }));
  return { facts, analyses, content: version.content, done };
}

// Every way a figure may fairly be written.
function spellings(value) {
  if (value === '<5') return ['5'];
  if (typeof value !== 'number') return [];
  const forms = [value, ...(Math.abs(value) <= 1 ? [value * 100] : [])];
  return forms.flatMap((v) => [String(v), ...[0, 1, 2, 3].map((d) => v.toFixed(d))]).map((s) => s.replace(/^-/, ''));
}

// Refuses a number that no cited figure or passage holds.
function traceable(text, facts, passages = '') {
  const allowed = new Set([...facts.flatMap((f) => spellings(f.value)), ...(passages.match(/\d+(?:\.\d+)?/g) || [])]);
  const extra = (text.match(/\d+(?:[.,]\d+)*/g) || []).find((n) => !allowed.has(n));
  if (extra) throw say(`${extra} is not among the figures you cited`);
}

const NEGATED = /\b(cannot|can not|does not|do not|did not|not|no) (show|shows|establish|establishes|prove|proves|imply|implies|be read as)( that)?( a)? (cause|causes|causation|causal \w+)/gi;
const CAUSAL = /\b(caus\w+|cause|leads? to|led to|results? in|resulted in|due to|because of|effects? of|impact of|prevent\w*|reduc(es|ed) the risk|increas(es|ed) the risk|improv\w+|worsen\w*|driv(es|en)|protect\w+|attributable)\b/i;

// A word list: it stops plain causal wording, not every way of implying it (R7).
function notCausal(text) {
  const found = CAUSAL.exec(text.replace(NEGATED, ''));
  if (found) throw say(`"${found[0]}" claims cause; say what was seen together`);
}

module.exports = { runFacts, traceable, notCausal, FACTS };
