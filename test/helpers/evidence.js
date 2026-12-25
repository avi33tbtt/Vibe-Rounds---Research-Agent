// Stub replies for the statistical, evidence and discovery agents. Invented placeholder text.
const { finish } = require('./candidate');

const statisticsReply = () => finish({ comments: [], summary: 'The checks are listed.', exploratory: [] });
const evidenceReply = (text = 'Both groups were counted.', facts = ['f1']) =>
  finish({ findings: [{ text, facts }], comparisons: [], limitations: ['One dataset only.'] });

module.exports = { statisticsReply, evidenceReply };

const exploreReply = (text = 'Age may go together with decline.') =>
  finish({ hypotheses: [{ text, facts: [] }], questions: ['Is the pattern seen in another year?'] });
module.exports.exploreReply = exploreReply;
