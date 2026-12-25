// The protocol agent (PLAN §7): drafts a version for a user to approve. It words the text; code attaches the
// cohort, thresholds and pinned analyses. It cannot approve (R4).
const { runAgent, say } = require('./loop');
const { approved } = require('../context/resolver');
const { feedFor } = require('../execution/feeds');
const { addVersion } = require('../study/protocol');

const TEXT = ['question', 'rationale', 'design', 'population', 'followUp', 'analysisPlan'];
const LINES = ['exposures', 'outcomes', 'include', 'exclude', 'limitations', 'requiredData'];
const PARTS = { object: Object.fromEntries([...TEXT, ...LINES].map((k) => [k, { text: 2000 }])) };
const lines = (v) => [].concat(v ?? '').join('\n').split('\n').map((l) => l.trim()).filter(Boolean);

// Approved package capabilities that can be fed from a cohort.
const usable = async (db) => [...(await approved(db)).values()].filter((c) => c.manifest.integration === 'package' && feedFor(c.manifest));

const protocolRole = (capabilities) => ({
  name: 'protocol',
  task: `Write the final wording of the protocol from the chosen candidate. Lists take one item per line. Name the analyses
to run from the list given. State no results and nothing about published work.`,
  maxSteps: 3,
  input: { object: { candidate: PARTS, available: { list: { object: { id: { code: true }, name: { text: 200 } } } } } },
  output: { object: { parts: PARTS, analyses: { max: 5, list: { code: true } } } },
  tools: {},
  check: (ctx, out) => {
    for (const k of [...TEXT, ...LINES]) if (k !== 'exclude' && !lines(out.parts[k]).length) throw say(`${k} is empty`);
    if (out.analyses.some((a) => !capabilities.some((c) => c.capability === a))) throw say('name only analyses from the list');
    return out;
  },
});

// chosen: { candidateId, definition, demoValues } from the feasibility agent, or { candidateId } for a design
// that is only drafted.
async function draftProtocol({ pool, model, studyId, userId, chosen, thresholds }) {
  const row = (await pool.query('SELECT * FROM candidate WHERE id = $1 AND study_id = $2', [chosen.candidateId, studyId])).rows[0];
  if (!row) throw new Error('no such candidate in this study');
  const runnable = row.executable && Boolean(chosen.definition);
  const capabilities = runnable ? await usable(pool) : [];
  const content = { ...row.content, design: row.design };
  const candidate = Object.fromEntries([...TEXT, ...LINES].map((k) => [k, [].concat(content[k] ?? '').join('\n')]));
  const available = capabilities.map((c) => ({ id: c.capability, name: c.manifest.name }));
  const { output } = await runAgent({ pool, model, role: protocolRole(capabilities), studyId, userId, input: { candidate, available } });
  const { include, exclude, design, ...parts } = Object.fromEntries([
    ...TEXT.map((k) => [k, output.parts[k].trim()]), ...LINES.map((k) => [k, lines(output.parts[k])])]);
  const limitations = [...parts.limitations,
    ...(chosen.demoValues?.length ? [`Demo values chosen by a model, not from a named source: ${chosen.demoValues.join(', ')}`] : []),
    ...(row.executable ? [] : ['This design is not executed by the engine; it needs its own approvals.'])];
  const protocol = {
    // The design kind is the candidate's: a model's wording cannot turn one design into another.
    ...parts, design: row.design, limitations, eligibility: { include, exclude },
    ...(runnable && { cohort: chosen.definition, thresholds,
      analyses: capabilities.filter((c) => output.analyses.includes(c.capability))
        .map((c) => ({ capability: c.capability, version: c.version, checksum: c.checksum })) }),
  };
  return addVersion(pool, { studyId, content: protocol, reason: `drafted by the protocol agent from candidate ${row.id}`, userId });
}

module.exports = { draftProtocol };
