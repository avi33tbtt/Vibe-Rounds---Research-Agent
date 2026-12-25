// Logistic regression on yes/no features by Newton steps, with a small ridge so it settles (row P31.3a). The
// intercept is not penalised. Research only, on synthetic data (ND-65).

function solve(matrix, vector) {
  const a = matrix.map((row, i) => [...row, vector[i]]);
  const n = vector.length;
  for (let c = 0; c < n; c += 1) {
    for (let r = c + 1; r < n; r += 1) {
      const by = a[r][c] / a[c][c];
      for (let k = c; k <= n; k += 1) a[r][k] -= by * a[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r -= 1) x[r] = (a[r][n] - x.reduce((sum, v, k) => sum + (k > r ? a[r][k] * v : 0), 0)) / a[r][r];
  return x;
}

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

// rows: [{ x: [0 or 1], y: boolean }]. Returns { weights: [intercept, one per feature] }.
function fitLogistic(rows, { ridge = 1, steps = 25 } = {}) {
  const size = (rows[0]?.x.length ?? 0) + 1;
  const weights = new Array(size).fill(0);
  for (let step = 0; step < steps; step += 1) {
    const slope = weights.map((w, i) => (i ? -ridge * w : 0));
    const curve = weights.map((_, i) => weights.map((__, j) => (i === j ? (i ? ridge : 1e-9) : 0)));
    for (const { x, y } of rows) {
      const on = [0, ...x.flatMap((v, i) => (v ? [i + 1] : []))];
      const p = sigmoid(on.reduce((sum, i) => sum + weights[i], 0));
      for (const i of on) {
        slope[i] += (y ? 1 : 0) - p;
        for (const j of on) curve[i][j] += p * (1 - p);
      }
    }
    const move = solve(curve, slope);
    move.forEach((d, i) => { weights[i] += d; });
    if (move.every((d) => Math.abs(d) < 1e-8)) break;
  }
  return { weights };
}

const predictLogistic = ({ weights }, x) => sigmoid(x.reduce((sum, v, i) => sum + v * weights[i + 1], weights[0]));

module.exports = { fitLogistic, predictLogistic, sigmoid };
