// Pathway evaluation (PLAN §5.6) for one patient: do its criteria match the recorded problems, which steps run,
// and what happened in date order. A pathway is content: it chooses analytics, and is never run as code.
// "no_record" means nothing matching is recorded, not that the patient lacks the condition.
const { ConnectorError } = require('./base');
const { runCaseAnalytic } = require('./case');
const { reader, listFiles, readVerified } = require('./marketplace/read');

async function readPathways(source) {
  const read = reader(source);
  const out = [];
  for (const f of (await listFiles(read)).filter((x) => x.role === 'template')) {
    if (!/^fhir\/case\/pathways\/[a-z0-9-]+\.json$/.test(f.path)) throw new Error(`unsafe path: ${f.path}`);
    out.push({ ...JSON.parse(await readVerified(read, f)), sha256: f.sha256 });
  }
  return out;
}

const column = (section, name) => section.cols.indexOf(name);

function criteria(pathway, problems) {
  const names = [];
  for (const s of problems.sections) {
    const at = column(s, 'Name (demo dictionary)');
    if (at >= 0 && column(s, 'Code') >= 0) names.push(...s.rows.map((r) => String(r[at] || '')));
  }
  const wanted = (pathway.appliesWhen?.conditions || []).map((c) => String(c).toLowerCase());
  // Whole words, so "ckd" does not match inside another word.
  const matched = names.filter((n) => wanted.some((w) => ` ${n.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `.includes(` ${w} `)));
  return { status: matched.length ? 'met' : 'no_record', matched: [...new Set(matched)] };
}

function progression(result) {
  const s = result.sections.find((x) => x.id === 'events');
  if (!s) throw new ConnectorError('case', 'bad_response', 'no pathway events');
  return s.rows.map((r) => ({
    date: r[column(s, 'Date')], lane: r[column(s, 'Lane')], event: r[column(s, 'Event')],
    daysSinceFirst: r[column(s, 'Days since first event')],
  }));
}

async function evaluatePathway(conn, { pathway, batchId, patientId }) {
  const who = { batchId, patientId, mode: 'v4' };
  const applies = criteria(pathway, await runCaseAnalytic(conn, { ...who, analytic: 'problem-list' }));
  const steps = [];
  for (const step of pathway.steps || []) {
    const skip = (reason) => steps.push({ analytic: String(step.analytic), status: 'skipped', reason });
    if (applies.status !== 'met') { skip('the pathway criteria are not met'); continue; }
    if (step.modes && !step.modes.includes('v4')) { skip('not offered with dates'); continue; }
    if (Object.keys(step.params || {}).length) { skip('needs parameters'); continue; }
    try {
      const { sections } = await runCaseAnalytic(conn, { ...who, analytic: step.analytic });
      steps.push({ analytic: step.analytic, status: 'ran', sections });
    } catch (err) {
      // An analytic the app will not run is reported; a lost connection or a wrong answer stops everything.
      if (err.code !== 'http' || err.status >= 500) throw err;
      skip(err.message);
    }
  }
  return {
    patientLevel: true, batchId, patientId,
    pathway: { key: pathway.key, title: pathway.title, status: pathway.status || 'unknown', sha256: pathway.sha256 },
    criteria: applies,
    steps,
    progression: progression(await runCaseAnalytic(conn, { ...who, analytic: 'case-pathway' })),
  };
}

module.exports = { readPathways, evaluatePathway };
