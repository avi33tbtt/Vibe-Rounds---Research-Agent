# VibeRounds Research Intelligence Engine: Plan

**Prototype. Synthetic data only. Not for clinical use. Nothing here is clinically reviewed.**

Progress and tasks: [TRACKER.md](TRACKER.md). This file is the design; open only the section a task names.

## 1. Vision
An autonomous research environment that assembles its own investigation workflow from validated clinical knowledge and executable analytics across the VibeRounds apps, plans studies from what is already known, shows the plan, execution and output to the user, and produces a reproducible dossier.

Lifecycle: **Literature → Knowledge → Research question → Study design → Feasibility → Patient/population context → Analytics → Findings → Evidence → New questions.**

It is its own infrastructure, not a part of Patterns, and more than autonomous FHIR pattern discovery. Clinical context, analytical knowledge and deterministic code are reusable; workflows are composable; agents discover and coordinate them.

## 2. Rules that do not bend
- **R1** No capability becomes executable because an agent found it. It must pass compatibility, integrity, permission and validation checks.
- **R2** AI decides, deterministic code calculates. No number in a result comes from a model.
- **R3** Never download and run arbitrary repository code. Only approved, pinned, checksummed implementations run.
- **R4** A study runs only after a user approves a protocol version.
- **R5** A protocol change during execution creates a new version with its reason, shown to the user. Never silent. Changes to population, exposure, outcome, eligibility or analysis need re-approval; a retry of the same step is only logged.
- **R6** Every claim is labelled **published evidence** (with a traceable source), **hypothesis** (the system's own) or **dataset finding** (from this data).
- **R7** Observational FHIR data is not causal proof. Prospective interventions, new data collection and human-subject research need their own approvals and governance. The engine may draft such designs; it never executes them.
- **R8** A model never receives patient rows or identifiers: only allow-listed aggregates with small cells masked (counts under 5, as Patterns does).
- **R9** Synthetic data only until a real-use policy is accepted.
- **R10** No invented clinical content: codes, thresholds and definitions come from a named source or are marked demo.

## 3. The unit: a Study
The Study is the persistent, auditable object. Agents are workers on it. Neither an Agent nor a Pattern is the unit.

| Part | Held as |
|---|---|
| Research question, scientific rationale | protocol version |
| Literature references | `reference` rows |
| Hypotheses | `hypothesis` rows (registry), with status |
| Study design, population and cohort definitions | protocol version |
| Contextual resources selected | pinned `id@version` list |
| Deterministic capabilities selected | pinned `id@version` + checksum |
| Statistical analysis plan | protocol version |
| Feasibility assessment | `feasibility` record |
| Approved protocol versions | append-only `protocol_version` + `approval` |
| Execution history | append-only `run`, `step`, `decision`, `deviation` |
| Results and evidence | `result` with provenance |
| Limitations, future questions | part of the dossier |

States: `draft → knowledge → designed → feasibility → protocol-ready → approved → running → evaluating → complete` (also `rejected`, `cancelled`, `failed`). Studies are grouped in **research projects**. An **investigation plan** is the step graph compiled from an approved protocol.

## 4. Six context layers
The orchestrator can search and compose all six through one interface: `search(layer, query)` and `get(id@version)`.

| # | Layer | Holds | Registry |
|---|---|---|---|
| 1 | Clinical element and terminology | FHIR, SNOMED CT, LOINC, RxNorm, local codes, concepts, mappings | element registry; terminology and mapping registry |
| 2 | Temporality | events, sequences, intervals, trajectories, time windows | temporal context registry |
| 3 | Contextual forms | clinical definitions, variables, relationships, rules | contextual forms registry (VCEI forms via Marketplace) |
| 4 | Case and cohort analytics | phenotyping, cohort, statistical and longitudinal methods | capability registry |
| 5 | Patient and population data | records, populations, data quality, provenance | data adapters |
| 6 | Study and scientific knowledge | literature, previous studies, established knowledge, gaps, protocols, designs, study templates | knowledge store |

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

## 6. Agents
One orchestrator plans, selects resources, delegates, coordinates execution and evaluates. An agent is a role: a prompt, an allow-listed tool set, typed input and output, and limits. It writes only to the Study. Start with one loop running roles in turn; add parallelism only if measured need.

| Team | Agent | Responsibility |
|---|---|---|
| Scientific knowledge | Literature | search and synthesise publications |
| | Knowledge | established findings and unresolved questions |
| | Research gap | potential gaps and hypotheses |
| Study design | Study design | observational or interventional designs |
| | Methodology | variables, outcomes, eligibility, methods |
| | Protocol | structured protocol |
| Feasibility | Feasibility | can the FHIR data support it |
| Clinical context | Context discovery | find resources across layers 1–3 |
| | Cohort and phenotyping | cohort definitions |
| | Temporal research | windows, sequences, trajectories |
| Analytics | Analytics execution | call approved capabilities |
| Statistical | Statistical | tests, models, assumptions, sensitivity |
| Discovery | Discovery and hypothesis | further patterns and hypotheses |
| Evidence | Evidence | strength, limitations, comparison with literature |

The AI decides which cohort, which definitions, which analytics and what to look at next. Code calculates eligibility, eGFR trajectories, summaries, intervals, group comparisons and missingness.

## 7. Workflow
Worked example: *"Investigate factors associated with progression of CKD in patients with type 2 diabetes."*

1. **Explore knowledge:** previous studies, known risk factors, established evidence.
2. **Find gaps:** unanswered questions and hypotheses.
3. **Design:** e.g. retrospective longitudinal cohort, with rationale, population, exposures, outcomes, follow-up.
4. **Check feasibility** (§8). Several candidate designs may be compared.
5. **Protocol:** objectives, eligibility, variables, analysis plan, limitations, required data.
6. **User reviews, edits, approves.**
7. **Execute:** resources, deterministic analytics, cohort construction, statistics.
8. **Evaluate:** findings, uncertainty, sensitivity analyses, limitations, comparison with published evidence.
9. **Dossier:** reproducible report and suggested further studies.

## 8. Feasibility
Runs on counts only, before approval. Each dimension gives pass / weak / fail with the numbers behind it.

| Dimension | Question |
|---|---|
| Patient availability | is the cohort sufficiently represented? |
| Variable availability | are required elements recorded? |
| Terminology coverage | can concepts be reliably identified? |
| Temporal completeness | is there enough follow-up? |
| Outcome availability | can the outcome be measured? |
| Statistical feasibility | is the sample suitable for the analysis? |
| Bias and missingness | what could invalidate the study? |

If infeasible, propose a feasible alternative and say what it no longer answers. Thresholds are set in the protocol and shown, not hidden in code.

Looking at outcomes during feasibility would bias the study, so feasibility reports availability, never effect estimates.

## 9. Research Workspace
Not a chat window. One study, three views; chat is at most a side aid.

| Study plan | Execution | Results |
|---|---|---|
| question and rationale | resources chosen from Marketplace | cohort characteristics |
| literature and gaps | agent per task | descriptive and comparative statistics |
| design and population | analytics invoked | longitudinal findings |
| exposure and outcome definitions | cohort construction and validation | hypothesis evaluation |
| eligibility | logs and decisions | sensitivity analyses |
| statistical analysis plan | deviations from protocol | limitations and evidence strength |
| feasibility and limitations | | further questions |

Every number links to its provenance. Protocol versions can be compared.

### 9.1 Two modes
A switch on every study, changeable at any time. The current mode is always visible and every action records who did it (user or agent).

| | Human-operated (default) | Auto |
|---|---|---|
| Who moves the study on | the user, one stage at a time | agents, stage after stage |
| Agents | suggest when asked; the user accepts or edits | do the work, show each step live |
| Needs a model | no | yes |
| Protocol approval (R4) and re-approval (R5) | user | user; auto mode waits |

Auto mode has pause, stop and "take over" (switches to human-operated at the next step boundary), and stays inside the study budget.

### 9.2 App interface
Modelled on the Cohort app (`VibeRounds-Clinical-Analytics-App`).

| Area | Contents |
|---|---|
| Navigation | Studies · Data · Capabilities · Settings · Audit log · About; sign in and out |
| Theme | the VibeRounds green tokens taken from the Cohort app, plus light/dark choice kept in the browser |
| Settings in the browser | AI provider, model, API key (write-only: never sent back), test connection, on/off; limits and budgets; users |
| Data import | upload FHIR Bundle, NDJSON or resources; fetch from a FHIR server; synthetic generator (patients, years, seed, batch name); list and delete batches |
| Database | connection status, initialise |
| Data readiness | coverage and quality checks; load terminology files; review codes for uncoded text |
| Outputs | download results and dossier; save and reopen a study file |
| Help | getting-started guide, sample data, about and limits |

Works at phone width. Every screen has empty, loading and error states. The API key is encrypted at rest on the server, never held in browser storage.

## 10. Architecture
```
Research Workspace        objectives · study plans · execution · results
Research Orchestrator     planning · selection · delegation · coordination · evaluation
Agents                    knowledge · design · feasibility · context · analytics · statistics · discovery · evidence
Marketplace + Registry    six context layers · deterministic code · analytics · study templates
Data and execution        FHIR · terminology · analytics runtimes · literature sources · reproducible storage
```
| Area | Parts |
|---|---|
| A. Context | element, terminology/mapping, temporal, forms registries; patient/population adapters |
| B. Capability | capability registry, code packages, app connectors, rule execution, validation and versioning |
| C. Agent | orchestrator and the agents in §6 |
| D. Research | projects, investigation plans, cohort definitions, hypothesis registry, execution history, evidence and provenance, reports |

## 11. Stack and layout (proposed)
Same as Patterns: Node ≥22, plain JavaScript (CommonJS), Express 5, PostgreSQL, React + Vite, `node:test`. No new dependency without the owner's OK.

```
apps/api  apps/web
packages/core/{study,context,capability,runtime,agents,knowledge,feasibility,evidence}
connectors/{cohort,case,patterns,marketplace}
vendor/<repo>@<commit>/     pinned modules with checksums
capabilities/  fixtures/  db/migrations/
```

## 12. Data access
Records are reached only through adapters with one interface: `describe`, `count`, `coverage`, `snapshot`. First adapter: a synthetic FHIR dataset held here. Apps reached as services must hold the same dataset: the engine imports it into each and records its hash; a mismatch in patient counts stops the run.

## 13. Reproducibility and security
- Pin protocol, resources, capabilities, data snapshot, model and prompts per run. Replay recomputes numbers without a model and must match.
- Model text is not reproducible; it is stored as produced and labelled.
- Login, roles (admin, researcher, reviewer), append-only audit.
- Service accounts for connectors, secrets outside the database and repo.
- Literature text and Marketplace content are untrusted data, never instructions.
- Budgets per study: model calls, capability runs, time.

## 14. Literature sources
Public APIs such as PubMed E-utilities and Europe PMC. Store identifiers (PMID, DOI), retrieval date and query. A reference that does not resolve cannot support a claim; a claim must point to the retrieved text it rests on. Show when only an abstract was read. Send no patient data in queries.

## 15. Release slices
1. **Capabilities:** registry runs one approved package and one service capability.
2. **Study by hand:** write, check feasibility, approve, run, see results, with no model.
3. **Agents:** knowledge, design, protocol.
4. **Autonomous execution and dossier.**

Slice 2 comes before agents so that every number is proven without a model.

## 16. Decisions to confirm
| ID | Proposed default |
|---|---|
| D1 | Stack as §11 (the chat's example said TypeScript package; your repos are JavaScript) |
| D2 | Manifests in Marketplace, registry here (§5.7) |
| D3 | Own login and database; connectors use service accounts in the other apps |
| D4 | LLM providers as in Patterns, off by default |
| D5 | First study: the CKD/type 2 diabetes example, on synthetic data |

## 17. Not in scope
Real patient data; clinical decision support; running interventional or prospective studies; causal claims from observational data; agents writing and running new analysis code.

## 18. Open points
- `Vibe-Rounds---EMR` could not be cloned, and VCEI Studio's code was not read. Tasks that need them start by reading them.
- Exact capability list per app comes from tasks C1–C3.
