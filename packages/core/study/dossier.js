// The dossier (PLAN §7): the report of one finished run, assembled by code from stored records only, so the
// same records always give the same dossier. No model is called and no time of export is written into it.
const { withTransaction } = require('../../../db/pool');
const { lockStudy, move } = require('./study');
const { runLog } = require('../execution/executor');
const { deviations } = require('../execution/deviations');
const { reportOf } = require('../agents/evidence');
const { sha256 } = require('../canonical');

const FORMAT = 'vrr-dossier/1';

async function buildDossier(db, { studyId, runId }) {
  const rows = async (sql, params) => (await db.query(sql, params)).rows;
  const study = (await rows('SELECT id, title FROM study WHERE id = $1', [studyId]))[0];
  if (!study) throw new Error('no such study');
  const id = runId || (await rows(
    `SELECT r.id FROM run r JOIN protocol_version v ON v.id = r.version_id JOIN step s ON s.run_id = r.id
     WHERE v.study_id = $1 AND s.name = 'run' AND s.status = 'succeeded' ORDER BY r.id DESC LIMIT 1`, [studyId]))[0]?.id;
  if (!id) throw new Error('the study has no finished run');
  const log = await runLog(db, id);
  if (log.status !== 'succeeded') throw new Error(`the run is ${log.status}, not finished`);
  const versions = await rows(
    `SELECT v.id, v.version, v.hash, v.reason, v.content, u.username AS "createdBy", p.username AS "approvedBy"
     FROM protocol_version v LEFT JOIN app_user u ON u.id = v.created_by
     LEFT JOIN approval a ON a.version_id = v.id LEFT JOIN app_user p ON p.id = a.approved_by
     WHERE v.study_id = $1 ORDER BY v.version`, [studyId]);
  const run = versions.find((v) => v.id === log.versionId);
  if (!run) throw new Error('that run is not of this study');
  const evidence = await reportOf(db, id, 'evidence');
  const discovery = await reportOf(db, id, 'discovery');
  if (!evidence || !discovery) throw new Error('the evidence and discovery reviews of this run come first');
  const plan = (await rows('SELECT snapshot_hash, dataset_id FROM investigation_plan WHERE id = $1', [log.planId]))[0];
  const results = log.steps.filter((s) => s.status === 'succeeded' && s.name !== 'run');
  const dossier = {
    format: FORMAT,
    notice: 'Prototype. Synthetic data only. Not for clinical use. Nothing here is clinically reviewed.',
    study,
    protocol: { version: run.version, hash: run.hash, approvedBy: run.approvedBy, content: run.content },
    versions: versions.map((v) => ({ version: v.version, hash: v.hash, reason: v.reason, createdBy: v.createdBy, approvedBy: v.approvedBy })),
    provenance: {
      runId: id, planHash: log.planHash, snapshot: plan.snapshot_hash, datasetId: plan.dataset_id,
      capabilities: results.filter((s) => s.detail?.provenance).map((s) => ({ step: s.name, ...s.detail.provenance })),
      decisions: await rows('SELECT actor_kind AS "actorKind", actor, text FROM decision WHERE run_id = $1 ORDER BY id', [id]),
      deviations: (await deviations(db, id)).map(({ version, reason, approved }) => ({ version, reason, approved })),
    },
    results: results.filter((s) => s.detail?.data || s.detail?.outputs)
      .map((s) => ({ step: s.name, label: 'dataset finding', data: s.detail.data ?? s.detail.outputs })),
    statistics: await reportOf(db, id, 'statistics'),
    evidence,
    literature: await rows(
      `SELECT r.pmid, r.doi, r.title, r.query, r.retrieved_on::text AS "retrievedOn" FROM reference r WHERE r.study_id = $1 ORDER BY r.id`, [studyId]),
    claims: await rows('SELECT id, label, text FROM claim WHERE study_id = $1 ORDER BY id', [studyId]),
    furtherQuestions: discovery.questions,
    exploratory: discovery.hypotheses.map((h) => ({ text: h.text, status: 'exploratory, not tested' })),
  };
  return { ...dossier, checksum: sha256(dossier) };
}

// Marks the study complete once its dossier can be built.
async function completeStudy(pool, { studyId, runId, userId }) {
  const dossier = await buildDossier(pool, { studyId, runId });
  await withTransaction(pool, async (client) => {
    const study = await lockStudy(client, studyId);
    if (study.state === 'evaluating') await move(client, study, 'complete', userId);
    else if (study.state !== 'complete') throw new Error(`study is ${study.state}, not evaluating`);
  });
  return dossier;
}

// One line of text, so stored words cannot add headings or markup to the report.
const line = (v) => String(v ?? '').replace(/\s+/g, ' ').replace(/[<>[\]]/g, (c) => `\\${c}`).trim();
const list = (items) => (items.length ? items.map((i) => `- ${i}`) : ['- none']);

function toMarkdown(d) {
  const p = d.protocol.content;
  return [
    `# ${line(d.study.title)}`, '', `**${d.notice}**`,
    '', '## Question', line(p.question), '', '## Design', line(`${p.design}. ${p.population}`),
    '', '## Protocol versions',
    ...list(d.versions.map((v) => line(`${v.version}: ${v.reason || 'first version'}; ${v.approvedBy ? `approved by ${v.approvedBy}` : 'not approved'}`))),
    '', '## Dataset findings',
    ...d.results.flatMap((r) => [`### ${line(r.step)}`, '```json', JSON.stringify(r.data, null, 1), '```']),
    '', `## Evidence (strength: ${d.evidence.strength.replace('_', ' ')})`,
    ...list(d.evidence.findings.map((f) => line(f.text))),
    '', '## Comparison with published evidence',
    ...list(d.evidence.comparisons.map((c) => line(`Claim ${c.claim}, ${c.relation.replace('_', ' ')}: ${c.note}`))),
    '', '## Claims', ...list(d.claims.map((c) => line(`${c.id} [${c.label.replace('_', ' ')}] ${c.text}`))),
    '', '## References',
    ...list(d.literature.map((r) => line(`${r.title} (${r.pmid ? `PMID ${r.pmid}` : `DOI ${r.doi}`}, retrieved ${r.retrievedOn})`))),
    '', '## Limitations', ...list([...p.limitations, ...d.evidence.limitations].map(line)),
    '', '## Exploratory, not tested', ...list(d.exploratory.map((h) => line(h.text))),
    '', '## Further questions', ...list(d.furtherQuestions.map(line)),
    '', '## Provenance',
    ...list([`run ${d.provenance.runId}`, `plan ${d.provenance.planHash}`, `data snapshot ${d.provenance.snapshot}`,
      `dossier checksum ${d.checksum}`, ...d.provenance.capabilities.map((c) => line(`${c.step}: checksum ${c.checksum}`))]),
    '',
  ].join('\n');
}

module.exports = { buildDossier, completeStudy, toMarkdown };
