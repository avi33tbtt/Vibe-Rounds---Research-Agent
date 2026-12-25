// The protocol as form text and back. The server validates; this only converts.
export const TEXTS = [['question', 'Question'], ['rationale', 'Rationale'], ['design', 'Design'], ['population', 'Population'],
  ['followUp', 'Follow-up'], ['analysisPlan', 'Statistical analysis plan']];
export const LISTS = [['exposures', 'Exposures'], ['outcomes', 'Outcomes'], ['include', 'Include'], ['exclude', 'Exclude'],
  ['limitations', 'Limitations'], ['requiredData', 'Required data']];
export const JSONS = [['cohort', 'Cohort definition'], ['thresholds', 'Feasibility thresholds'], ['analyses', 'Analyses'],
  ['sensitivity', 'Sensitivity runs']];

const lines = (v) => String(v || '').split('\n').map((l) => l.trim()).filter(Boolean);

export function toForm(content = {}) {
  const all = { ...content, include: content.eligibility?.include, exclude: content.eligibility?.exclude };
  return Object.fromEntries([
    ...TEXTS.map(([k]) => [k, all[k] || '']),
    ...LISTS.map(([k]) => [k, (all[k] || []).join('\n')]),
    ...JSONS.map(([k]) => [k, all[k] === undefined ? '' : JSON.stringify(all[k], null, 2)]),
  ]);
}

export function fromForm(form) {
  const out = Object.fromEntries(TEXTS.map(([k]) => [k, form[k].trim()]));
  for (const [k] of LISTS) if (k !== 'include' && k !== 'exclude') out[k] = lines(form[k]);
  out.eligibility = { include: lines(form.include), exclude: lines(form.exclude) };
  for (const [k, label] of JSONS) {
    if (!form[k].trim()) continue;
    try { out[k] = JSON.parse(form[k]); } catch { throw new Error(`${label}: not valid JSON`); }
  }
  return out;
}
