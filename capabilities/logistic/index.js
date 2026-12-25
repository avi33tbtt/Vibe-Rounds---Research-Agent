// Ridge logistic regression on yes/no features. No estimate when an outcome class, or either level of a
// feature, holds 1 to 4 rows. No standard errors.
const { fitLogistic } = require('../../vendor/Vibe-Rounds---Patterns@1a58247/packages/core/ml/logistic.js');

const small = (n) => n > 0 && n < 5;

module.exports = ({ rows }) => {
  const size = rows[0]?.x.length ?? 0;
  if (rows.some((r) => r.x.length !== size)) throw new Error('every row needs the same number of features');
  const yes = rows.filter((r) => r.y).length;
  const levels = Array.from({ length: size }, (_, i) => rows.filter((r) => r.x[i]).length);
  const masked = !yes || yes === rows.length || [yes, ...levels].some((n) => small(n) || small(rows.length - n));
  return { fit: masked ? null : fitLogistic(rows) };
};
