// Temporal patterns in one case's own dated record. Descriptive, not judged. The output is patient-level.
const { analyze } = require('../../vendor/VibeRounds-Case-Based-Clinical-Analytics-App@97083aa/case-patterns.js');

module.exports = ({ record, windowDays, minRepeats }) => {
  const out = analyze(record, { windowDays, minRepeats });
  return { ...out, timeline: out.timeline || [] };
};
