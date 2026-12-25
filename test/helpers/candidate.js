// Stub replies for the design and methodology agents. Invented placeholder text.
const finish = (output) => ({ action: 'finish', output });
const head = (design) => ({ title: `A ${design}`, design, rationale: 'demo rationale' });
const methods = { population: 'adults', followUp: 'one year', analysisPlan: 'compare groups', exposures: 'blood pressure',
  outcomes: 'eGFR decline', include: 'CKD', exclude: '', limitations: 'observational', requiredData: 'eGFR' };
const designReplies = (...designs) => [finish({ candidates: designs.map(head) }), ...designs.map(() => finish(methods))];
module.exports = { finish, designReplies, head, methods };

const { definition } = require('./cohortdef');
const { followUp, ...criteria } = definition();
module.exports.criteria = criteria;
module.exports.cohortReplies = () => [finish(criteria), finish({ baselineDays: 0, minDays: followUp.minDays, why: 'demo' })];
