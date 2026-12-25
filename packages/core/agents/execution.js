// The analytics execution agent (PLAN §6). It can start the approved protocol's own plan and nothing else:
// compile and the executor refuse an unapproved version or capability (R1, R4). Code computes every result (R2).
const path = require('node:path');
const { runAgent, say } = require('./loop');
const { readSettings } = require('./settings');
const { compile } = require('../execution/compile');
const { createRun, executeRun } = require('../execution/executor');
const { addDecision } = require('../study/run');
const { sandboxRunner } = require('../runtime/sandbox');

const ROOT = path.join(__dirname, '../../..');

const executionRole = ({ datasetId, runner, root }) => ({
  name: 'execution',
  task: 'Run the approved plan once, then report in a sentence whether it finished. State no results.',
  maxSteps: 5,
  input: { object: { analyses: { max: 20, list: { object: { id: { code: true } } } } } },
  output: { object: { note: { text: 500 } } },
  tools: {
    run_plan: {
      about: "Runs the approved protocol's plan on the chosen data.",
      args: { object: {} },
      result: { object: { status: { oneOf: ['succeeded', 'failed', 'paused', 'cancelled'] }, 'step?': { code: true } } },
      run: async (ctx) => {
        if (ctx.seen.run) throw say('the plan has already been run');
        const { maxRuns } = await readSettings(ctx.pool);
        const used = (await ctx.pool.query('SELECT count(*)::int AS n FROM run r JOIN protocol_version v ON v.id = r.version_id WHERE v.study_id = $1', [ctx.studyId])).rows[0].n;
        if (used >= maxRuns) throw say(`the study's budget of ${maxRuns} runs is used up`);
        const version = (await ctx.pool.query('SELECT latest_version($1) AS id', [ctx.studyId])).rows[0].id;
        const plan = await compile(ctx.pool, { versionId: version, datasetId });
        const run = await createRun(ctx.pool, { planId: plan.id, userId: ctx.userId });
        await addDecision(ctx.pool, { runId: run.id, actorKind: 'agent', actor: 'execution', text: "started the approved protocol's plan" });
        const done = await executeRun(ctx.pool, { runId: run.id, userId: ctx.userId, runner, root });
        ctx.seen.run = { runId: run.id, status: done.status, reason: done.reason };
        return { status: done.status, ...(done.step && { step: done.step }) };
      },
    },
  },
  check: (ctx, out) => {
    if (!ctx.seen.run) throw say('run the plan first');
    return { ...out, ...ctx.seen.run };
  },
});

async function executeStudy({ pool, model, studyId, userId, datasetId, runner = sandboxRunner, root = ROOT }) {
  const version = (await pool.query('SELECT content FROM protocol_version WHERE id = latest_version($1)', [studyId])).rows[0];
  if (!version) throw new Error('the study has no protocol');
  const analyses = (version.content.analyses || []).map((a) => ({ id: a.capability }));
  return (await runAgent({ pool, model, role: executionRole({ datasetId, runner, root }), studyId, userId, input: { analyses } })).output;
}

module.exports = { executeStudy };
