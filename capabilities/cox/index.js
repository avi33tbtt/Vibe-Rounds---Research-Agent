// Cox model (Breslow ties). No estimate with fewer than 5 events or 5 non-events, or a yes/no covariate
// whose smaller group is under 5. Proportional hazards is not checked, and the output says so.
const { cox } = require('../../vendor/Vibe-Rounds---Patterns@1a58247/packages/core/ml/cox.js');

const SMALL = 5;
const smallGroup = (column) => column.every((v) => v === 0 || v === 1)
  && [0, 1].some((level) => { const n = column.filter((v) => v === level).length; return n > 0 && n < SMALL; });

module.exports = ({ rows }) => {
  const size = rows[0]?.x.length ?? 0;
  if (rows.some((r) => r.x.length !== size)) throw new Error('every row needs the same number of covariates');
  const events = rows.filter((r) => r.event).length;
  const small = events < SMALL || rows.length - events < SMALL
    || Array.from({ length: size }, (_, i) => rows.map((r) => r.x[i])).some(smallGroup);
  return { fit: small ? null : cox(rows), proportionalHazardsChecked: false };
};
