# Patterns inventory (C3)

Source: `avi33tbtt/Vibe-Rounds---Patterns` at `1a58247`. Details: [patterns.json](patterns.json). Read from source, not run.

## Pure modules to vendor
All are under `packages/core`, with no npm dependencies.

| Module | Function | For | Watch for |
|---|---|---|---|
| `ml/logrank.js` | `compareCurves` | C11 | needs `elements/survival.js` |
| `elements/survival.js` | `curve` | C12 | `open=true` unmasks small counts |
| `ml/cox.js` | `cox` | C12 | proportional hazards is not checked inside; no masking |
| `ml/logistic.js` | `fitLogistic` | C12 | yes/no features only; no standard errors |
| `elements/small-cells.js` | `maskSmall` | R8 | masks counts under 5 |

Patient-level: these return aggregates. Their inputs are per-patient rows without identifiers.

## Also there
Agent operations and built-in research templates are reached through the Patterns API (service connector, K6).
`patterns.json` lists every core module with its exports and imports.
