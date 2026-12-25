const { withTransaction } = require('../../../db/pool');
const { lockStudy, move } = require('./study');
const { definitionProblems } = require('../feasibility/cohort');
const { thresholdProblems } = require('../feasibility/assess');
const { sha256: hashProtocol } = require('../canonical');

// The protocol parts of PLAN §3.
const TEXTS = ['question', 'rationale', 'design', 'population', 'analysisPlan'];
const LISTS = ['exposures', 'outcomes', 'limitations', 'requiredData'];
// cohort: the machine-readable definition. Optional while drafting; needed to check feasibility or run.
const FIELDS = [...TEXTS, ...LISTS, 'followUp', 'eligibility', 'cohort', 'thresholds', 'analyses', 'sensitivity'];
const CLOSED = ['complete', 'rejected', 'cancelled', 'failed'];

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isTextList = (v) => Array.isArray(v) && v.every(isText);

function validateProtocol(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return ['protocol must be an object'];
  const errors = [];
  for (const k of Object.keys(p)) if (!FIELDS.includes(k)) errors.push(`unknown field: ${k}`);
  for (const k of [...TEXTS, 'followUp']) if (!isText(p[k])) errors.push(`${k}: text required`);
  for (const k of LISTS) if (!isTextList(p[k]) || !p[k].length) errors.push(`${k}: non-empty list of text required`);
  const e = p.eligibility;
  if (!e || !isTextList(e.include) || !e.include.length || !isTextList(e.exclude)
      || Object.keys(e).some((k) => k !== 'include' && k !== 'exclude')) {
    errors.push('eligibility: { include: [..], exclude: [..] } required');
  }
  if (p.cohort !== undefined) errors.push(...definitionProblems(p.cohort));
  if (p.thresholds !== undefined) errors.push(...thresholdProblems(p.thresholds));
  // Capabilities are pinned to the build the approver saw.
  if (p.analyses !== undefined && !(Array.isArray(p.analyses) && p.analyses.every((a) => a
      && Object.keys(a).sort().join() === 'capability,checksum,version'
      && isText(a.capability) && isText(a.version) && /^[0-9a-f]{64}$/.test(a.checksum)))) {
    errors.push('analyses: list of { capability, version, checksum } required');
  }
  // Declared before approval, so they cannot be picked after seeing results.
  const changes = ['minDays', 'percent', 'baselineDays'];
  if (p.sensitivity !== undefined && !(Array.isArray(p.sensitivity) && p.sensitivity.every((s) => s && isText(s.name)
      && Object.keys(s).every((k) => k === 'name' || (changes.includes(k) && Number.isInteger(s[k]) && s[k] >= 0))))) {
    errors.push(`sensitivity: list of { name, ${changes.join(', ')} } required`);
  }
  return errors;
}

const addVersion = (pool, { studyId, content, reason, userId }) => withTransaction(pool, async (client) => {
  const errors = validateProtocol(content);
  if (errors.length) throw new Error(`invalid protocol: ${errors.join('; ')}`);
  let study = await lockStudy(client, studyId);
  if (CLOSED.includes(study.state)) throw new Error(`study is ${study.state}`);
  const r = await client.query(
    `INSERT INTO protocol_version (study_id, version, content, hash, reason, created_by)
     SELECT $1, coalesce(max(version), 0) + 1, $2, $3, $4, $5 FROM protocol_version WHERE study_id = $1
     RETURNING *`,
    [studyId, JSON.stringify(content), hashProtocol(content), reason || null, userId]);
  // An approved or running study cannot carry on under an unapproved version (R5).
  if (['approved', 'running', 'evaluating'].includes(study.state)) {
    study = await move(client, study, 'protocol-ready', userId);
  }
  return r.rows[0];
});

module.exports = { validateProtocol, hashProtocol, addVersion };
