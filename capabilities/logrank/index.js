// Two-group log-rank test with Kaplan-Meier points, masked for small groups.
const { compareCurves } = require('../../vendor/Vibe-Rounds---Patterns@1a58247/packages/core/ml/logrank.js');

module.exports = ({ first, second }) => compareCurves(first, second);
