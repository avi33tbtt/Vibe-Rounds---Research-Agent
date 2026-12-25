// Kaplan-Meier curve for one group, always masked for small numbers. rows: [days, event 0 or 1].
const { finishSurvival } = require('../../vendor/Vibe-Rounds---Patterns@1a58247/packages/core/elements/survival.js');

module.exports = ({ times }) => {
  const [curve] = finishSurvival({ kinds: { all: { times, already: 0, unknown: 0 } } }, false).curves;
  return { patients: curve.patients, points: curve.points };
};
