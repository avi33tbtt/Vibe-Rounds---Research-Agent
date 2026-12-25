// Groups under 5 patients are masked (ND-2). Records and data points go too, as they hint at the group.
const SMALL = 5;

function maskSmall(element) {
  if (element.patients >= SMALL) return element;
  return { ...element, patients: '<5', records: null, dataPoints: null };
}

// For the owner's own screen only (ND-57): the true counts, with small groups marked. Never for an export,
// a report or anything sent to a model.
const markSmall = (element) => (element.patients >= SMALL ? element : { ...element, small: true });

module.exports = { maskSmall, markSmall };
