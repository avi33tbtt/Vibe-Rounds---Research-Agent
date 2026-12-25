// Cox proportional hazards by Newton-Raphson with Breslow ties (row P28.3a). The proportional-hazards check is
// row P28.3b: until then a result must not be shown as checked.
// rows: [{ days, event: 0 or 1, x: [numbers] }]. Returns { coefficients, errors, events }, or null when the data
// cannot fix every coefficient (a constant or repeated column, or perfect separation).

// Inverse by Gauss-Jordan with partial pivoting; null if singular.
function invert(matrix) {
  const n = matrix.length;
  const a = matrix.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c += 1) {
    let pivot = c;
    for (let r = c + 1; r < n; r += 1) if (Math.abs(a[r][c]) > Math.abs(a[pivot][c])) pivot = r;
    if (Math.abs(a[pivot][c]) < 1e-10) return null;
    [a[c], a[pivot]] = [a[pivot], a[c]];
    a[c] = a[c].map((v) => v / a[c][c]);
    for (let r = 0; r < n; r += 1) if (r !== c) a[r] = a[r].map((v, j) => v - a[r][c] * a[c][j]);
  }
  return a.map((row) => row.slice(n));
}

function cox(rows, { steps = 30, tolerance = 1e-9 } = {}) {
  const size = rows[0]?.x.length ?? 0;
  const events = rows.filter((r) => r.event).length;
  if (!size || !events) return null;
  // Latest first, so the risk set only grows.
  const times = [...Map.groupBy([...rows].sort((a, b) => b.days - a.days), (r) => r.days).values()];
  let beta = Array(size).fill(0);
  for (let step = 0; step < steps; step += 1) {
    let s0 = 0;
    const s1 = Array(size).fill(0);
    const s2 = s1.map(() => Array(size).fill(0));
    const gradient = Array(size).fill(0);
    const information = s1.map(() => Array(size).fill(0));
    for (const here of times) {
      for (const { x } of here) {
        const risk = Math.exp(x.reduce((sum, v, i) => sum + v * beta[i], 0));
        s0 += risk;
        for (let i = 0; i < size; i += 1) {
          s1[i] += risk * x[i];
          for (let j = 0; j < size; j += 1) s2[i][j] += risk * x[i] * x[j];
        }
      }
      const dead = here.filter((r) => r.event);
      for (let i = 0; i < size && dead.length; i += 1) {
        gradient[i] += dead.reduce((sum, r) => sum + r.x[i], 0) - (dead.length * s1[i]) / s0;
        for (let j = 0; j < size; j += 1) information[i][j] += dead.length * (s2[i][j] / s0 - (s1[i] * s1[j]) / s0 ** 2);
      }
    }
    const inverse = invert(information);
    if (!inverse) return null;
    const move = inverse.map((row) => row.reduce((sum, v, i) => sum + v * gradient[i], 0));
    if (move.some((v) => !Number.isFinite(v))) return null;
    if (Math.max(...move.map(Math.abs)) < tolerance) {
      return { coefficients: beta, errors: inverse.map((row, i) => Math.sqrt(row[i])), events };
    }
    beta = beta.map((v, i) => v + move[i]);
  }
  return null; // did not settle
}

module.exports = { cox };
