// Two-group log-rank test and curves (row P28.1). Each group is [[days, 1 for the outcome or 0 for censored]].
const { curve } = require('../elements/survival.js');

const LEAST = 20; // patients needed in each group, a demo value (ND-6)
const SMALL = 5;

// Chi-square with one degree of freedom, and its p-value.
function logrank(first, second) {
  const all = [...first.map((t) => [...t, 1]), ...second.map((t) => [...t, 0])].sort((a, b) => a[0] - b[0]);
  let atRisk = all.length;
  let inFirst = first.length;
  let observed = 0;
  let expected = 0;
  let variance = 0;
  for (const [, here] of Map.groupBy(all, ([day]) => day)) {
    const d = here.filter(([, event]) => event).length;
    if (d) {
      const share = inFirst / atRisk;
      observed += here.filter(([, event, one]) => event && one).length;
      expected += d * share;
      if (atRisk > 1) variance += (d * share * (1 - share) * (atRisk - d)) / (atRisk - 1);
    }
    atRisk -= here.length;
    inFirst -= here.filter(([, , one]) => one).length;
  }
  if (!variance) return null;
  const chiSquare = (observed - expected) ** 2 / variance;
  return { chiSquare, p: erfc(Math.sqrt(chiSquare / 2)), observed, expected };
}

// Complementary error function for x >= 0 (Numerical Recipes, relative error under 1.2e-7).
function erfc(x) {
  const t = 1 / (1 + x / 2);
  const c = [-1.26551223, 1.00002368, 0.37409196, 0.09678418, -0.18628806, 0.27886807, -1.13520398, 1.48851587, -0.82215223, 0.17087277];
  return t * Math.exp(-x * x + c.reduceRight((sum, k) => sum * t + k, 0));
}

// Masked for storing (ND-2): curve points follow the survival rules, and the test is given only when each group
// has enough patients and the outcomes and non-outcomes are not small groups.
function compareCurves(first, second) {
  const enough = first.length >= LEAST && second.length >= LEAST;
  const groups = [first, second].map((times) => (times.length < LEAST ? { patients: null, points: [] }
    : { patients: times.length, points: curve(times) }));
  const events = [...first, ...second].filter(([, e]) => e).length;
  const result = enough && events >= SMALL ? logrank(first, second) : null;
  return { groups, test: result && { chiSquare: result.chiSquare, p: result.p } };
}

module.exports = { logrank, compareCurves, erfc };
