// Masks every group under 5 patients, with its record and data point counts.
const { maskSmall } = require('../../vendor/Vibe-Rounds---Patterns@1a58247/packages/core/elements/small-cells.js');

module.exports = ({ groups }) => ({ groups: groups.map(maskSmall) });
