const { createHash } = require('node:crypto');
const { withTransaction } = require('../../../db/pool');
const { lockStudy, move } = require('./study');

// The protocol parts of PLAN §3.
const TEXTS = ['question', 'rationale', 'design', 'population', 'analysisPlan'];
const LISTS = ['exposures', 'outcomes', 'limitations', 'requiredData'];
const FIELDS = [...TEXTS, ...LISTS, 'followUp', 'eligibility'];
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
  return errors;
}

// Key order must not change the hash (jsonb does not keep it).
const canonical = (v) => {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
};
const hashProtocol = (content) => createHash('sha256').update(canonical(content)).digest('hex');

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
