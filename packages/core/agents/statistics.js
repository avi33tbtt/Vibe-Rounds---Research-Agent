// The statistical agent (PLAN §6): code checks what can be checked and runs the declared sensitivity analyses
// as part of the run; the agent says what the checks mean. New runs it suggests are exploratory and not run.
const { runAgent, say } = require('./loop');
const { runFacts, traceable, notCausal, FACTS } = require('./facts');

const STATUS = ['met', 'not_met', 'unknown'];

function checks({ analyses, done, content }) {
  const groups = Object.values(done.get('comparative')?.data || {});
  const shown = (k) => (groups.length && groups.every((g) => typeof g[k] === 'number') ? 'met' : 'not_met');
  const out = [{ name: 'groups_reportable', status: shown('patients') }, { name: 'events_reportable', status: shown('events') }];
  analyses.forEach((a, i) => {
    const outputs = done.get(`analysis_${i + 1}`)?.outputs || {};
    out.push({ name: `test_available:${a.capability}`, status: (outputs.test ?? outputs.fit) ? 'met' : 'not_met' });
    if (outputs.proportionalHazardsChecked === false) out.push({ name: `proportional_hazards:${a.capability}`, status: 'unknown' });
  });
  const difference = (c) => (typeof c?.exposed?.proportion === 'number' && typeof c.unexposed?.proportion === 'number'
    ? Math.sign(c.exposed.proportion - c.unexposed.proportion) : null);
  const primary = difference(done.get('comparative')?.data);
  for (const [i, s] of (done.get('sensitivity')?.data || []).entries()) {
    const d = difference(s.comparative);
    out.push({ name: `same_direction:sensitivity_${i + 1}`, status: d === null || primary === null ? 'unknown' : d === primary ? 'met' : 'not_met' });
  }
  if (!content.sensitivity?.length) out.push({ name: 'sensitivity_declared', status: 'not_met' });
  return out;
}

const statisticsRole = (facts, found) => ({
  name: 'statistics',
  task: 'Comment on each check and summarise what the tests show and do not show. Cite only given numbers. Association is not cause.',
  maxSteps: 4,
  input: { object: { facts: FACTS, checks: { max: 60, list: { object: { name: { text: 100 }, status: { oneOf: STATUS } } } } } },
  output: { object: { comments: { max: 60, list: { object: { check: { text: 100 }, comment: { text: 500 } } } },
    summary: { text: 1500 }, exploratory: { max: 5, list: { text: 300 } } } },
  tools: {},
  check: (ctx, out) => {
    for (const c of out.comments) if (!found.some((f) => f.name === c.check)) throw say(`there is no check named ${c.check.slice(0, 60)}`);
    for (const text of [out.summary, ...out.comments.map((c) => c.comment)]) { traceable(text, facts); notCausal(text); }
    return out;
  },
});

async function reviewStatistics({ pool, model, studyId, userId, runId }) {
  const run = await runFacts(pool, runId, studyId);
  const found = checks(run);
  const { output } = await runAgent({ pool, model, role: statisticsRole(run.facts, found), studyId, userId, input: { facts: run.facts, checks: found } });
  const content = { checks: found, ...output };
  await pool.query("INSERT INTO agent_report (run_id, kind, content) VALUES ($1,'statistics',$2)", [runId, JSON.stringify(content)]);
  return content;
}

module.exports = { reviewStatistics, checks };
