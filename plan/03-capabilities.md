# Capabilities, registry, sources

[Index](../PLAN.md)

## 5. Capabilities

### 5.1 Three separate acts
**Discover** (what can other apps do) → **Acquire** (get the approved package or service binding) → **Execute** (run it in a controlled runtime). Discovery only reads manifests and grants nothing.

### 5.2 Manifest (`vrr-capability/1`)
```json
{
  "format": "vrr-capability/1",
  "capability_id": "longitudinal_egfr_analysis",
  "name": "Longitudinal eGFR Analysis",
  "category": "temporal_analytics",
  "source": { "app": "viberounds_analytics", "repo": "", "commit": "" },
  "version": "1.0.0",
  "integration": "service | package",
  "binding": { "connector": "", "operation": "" },
  "inputs": { "patient_cohort": "FHIR Patient references", "observation_code": "LOINC or local code", "time_window": "date interval" },
  "outputs": { "patient_trajectories": "structured results", "population_summary": "statistics", "quality_metrics": "validation results" },
  "requires": { "data": [], "content": [], "runtime": "" },
  "dependencies": [],
  "integrity": { "sha256": "" },
  "permissions": { "data": "read", "network": [], "patient_level_output": false },
  "execution_mode": "deterministic"
}
```
This is an illustration, not an existing capability. Real inputs and outputs are JSON Schema.

Categories: cohort calculations, case analytics, patient calculations, temporal, longitudinal, pattern analytics, relationships and discovery, statistical methods, comparisons and tests, clinical rules.

### 5.3 Registry
Discover, index, describe, version, validate. Stores manifest, version, dependencies, source location, integrity and execution requirements. Status: `discovered → checked → approved → executable`, or `rejected` / `revoked`. A new version or checksum starts again at `discovered`.

Gates (R1): **compatibility** (schema, runtime, data and content needs), **integrity** (checksum and pinned commit; for a service, its reported build), **permission** (a named admin approves; data and network scope), **validation** (golden fixtures give the expected output, twice, identically).

### 5.4 Standard execution interface
`execute(capability@version, inputs, scope) → { status, outputs, quality, provenance }`. Input contract checked, run with time and size limits, output contract checked, patient-level outputs kept from models. Provenance: capability, version, checksum, input hash, data snapshot, time, duration, output hash.

### 5.5 Two ways to integrate (support both)
- **Service:** the app exposes an API. Best for independently deployed apps (e.g. cohort analytics).
- **Package:** a validated module, vendored at a pinned commit with a checksum, loaded into the runtime. Best for standalone algorithms (e.g. temporal calculations, statistics, clinical rules).

The orchestrator sees only capabilities and never how an app implements them.

### 5.6 Sources
| Source | Capabilities |
|---|---|
| Cohort app (Clinical Analytics) | cohort statistics, disease analytics, population comparisons |
| Case app | patient-level analytics, case exploration |
| Patterns | element discovery, relationships, patterns, hypotheses |
| VCEI Studio | contextual forms, clinical rules, definitions |
| Clinical pathways | pathway evaluation, criteria, progression |
| Research infrastructure (this repo) | statistical methods, longitudinal analysis, validation |

### 5.7 What the code holds today (read on 2026-12-25, not run)
| Repo | Reusable | Constraint |
|---|---|---|
| Cohort | `analytics.js` `createEngine(...).run`, `/api/analytics/catalog/run`, pathways, pattern builder | SQL bound to its Postgres; no package exports; cookie login only. **Without `cohortId` the latest active cohort is applied, and HTTP cannot turn this off.** `LICENSE` says MIT, `package.json` says ISC |
| Case | pure `case-patterns.js`, `case-diff.js`, `lab-ranges.js`; `/api/case-analytics/run` | 20-case basket, not a cohort engine; cookie login only; Node ≥22 |
| Patterns | pure `packages/core` (Cox, log-rank, logistic, FP-growth, sequences, survival, small-cell masking), research templates, a single-agent loop with fixed operations | cookie login only; no hypothesis entity |
| Marketplace | checksum-verified pathways, profiles, cohort modules, rules, draft forms and analytics | no capability manifests yet; checksums are not signatures |

So: **do not rewrite statistics.** Vendor pure modules as packages; reach the engines as services.

Placement: manifests are published in the Marketplace as a new role `capability` (its contract says apps ignore unknown roles). The registry, approvals and runtime live here, so publishing never makes anything executable.
