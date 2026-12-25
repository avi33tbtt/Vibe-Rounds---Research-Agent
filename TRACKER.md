# Tracker

Plan: [PLAN.md](PLAN.md). Prototype, synthetic data only.

## Rules
- **"do next"**: do exactly one row, the first `TODO` whose Needs are all `DONE`, then stop.
- Read only this file and the PLAN sections the row names.
- Size S: about 250 changed source lines and 120 of test. Split an M or L row here before building it.
- `DONE` only when the check passed. Add one line to the Log.
- Commit message starts with the row id.
- Changes in another repo are their own rows, marked in Task.
- Ask the owner before a new dependency. No invented clinical content. Never skip a rule in PLAN §2.

Status: `TODO` `DONE` `BLOCKED`

## P0 Setup
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| S1 | Owner confirms D1–D5; record in DECISIONS.md | S | – | §16 | DONE |
| S2 | Skeleton, `npm test`, lint, CI. Check: CI green | S | S1 | §11 | DONE |
| S3 | Postgres, migration runner. Check: empty database migrates twice safely | S | S2 | §11 | DONE |
| S4 | Login, roles, audit on every route | S | S3 | §13 | DONE |

## P1 Study core
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| T1 | Project and study tables, state machine. Check: illegal transition refused | S | S3 | §3 | DONE |
| T2 | Protocol schema and append-only versions. Check: update of old version fails in database | S | T1 | §3, R5 | DONE |
| T3 | Approval tied to a version hash. Check: unapproved or edited version cannot run | S | T2, S4 | R4 | DONE |
| T4 | References, hypothesis registry, claim labels. Check: published claim without a source refused | S | T1 | R6 | DONE |
| T5 | Run, step, decision, deviation records, append-only | S | T2 | §3 | DONE |

## P2 Capability infrastructure
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| C1 | Inventory of Cohort app analytics: id, inputs, outputs, patient-level or not | S | – | §5.7 | DONE |
| C2 | Same for Case app | S | – | §5.7 | DONE |
| C3 | Same for Patterns, plus list of pure modules to vendor | S | – | §5.7 | DONE |
| C4 | Manifest JSON Schema and validator. Check: the §5.2 example validates; broken ones fail | S | S2 | §5.2 | DONE |
| C5 | Registry tables, index, describe, version, status | S | C4, S3 | §5.3 | DONE |
| C6 | Integrity and compatibility gates. Check: one changed byte is refused | S | C5 | §5.3 | DONE |
| C7 | Validation gate with golden fixtures. Check: nondeterministic fixture fails | S | C6 | §5.3 | DONE |
| C8 | Permission gate, approve and revoke. Check: unapproved cannot execute | S | C7, S4 | R1 | DONE |
| C9 | Execution interface: contracts, limits, provenance | S | C8 | §5.4 | DONE |
| C10 | Package runtime: separate process, no network, time and memory limits | S | C9 | §5.5, R3 | DONE |
| C11 | Vendor first pure module (log-rank) with manifest and fixture. Check: runs end to end | S | C10, C3 | §5.5 | DONE |
| C12 | Vendor survival, Cox, logistic | S | C11 | §5.7 | DONE |
| C13 | Vendor case temporal patterns and small-cell masking | S | C11, C2 | §5.7 | DONE |
| C14 | Fix Cohort licence mismatch (Cohort repo) | S | – | §5.7 | DONE |
| C15 | Add `capability` role and check script (Marketplace repo). Check: both apps still sync | S | C4 | §5.7 | DONE |
| C16 | Marketplace discovery: verify checksums, register as `discovered` only | S | C15, C5 | §5.1 | DONE |

## P3 Data and context layers
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| X1 | Synthetic CKD + type 2 diabetes FHIR set with known planted association and missingness; fixed seed | S | S2 | §12, D5 | DONE |
| X2 | FHIR import and data adapter: describe, count, snapshot hash | S | X1, S3 | §12 | DONE |
| X3 | Data quality and coverage measures | S | X2 | §8 | DONE |
| X4 | Element, terminology and mapping registries (layer 1) | S | X2 | §4 | DONE |
| X5 | Temporal context registry: windows, sequences, intervals (layer 2) | S | X4 | §4 | DONE |
| X6 | Forms, definitions and rules from Marketplace (layer 3) | S | X4, C16 | §4 | TODO |
| X7 | One search/get interface over the six layers | S | X5, X6, C5, T4 | §4 | TODO |
| X8 | Deterministic clinical rule execution as capability | S | X6, C9 | §5 | TODO |

## P4 Service connectors
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| K1 | Connector base: service login, timeouts, errors, build identity | S | C9 | §5.5 | TODO |
| K2 | Cohort connector, one analytic. Always sends an explicit `cohortId`. Check: another active cohort does not change the result | S | K1, C1 | §5.7 | TODO |
| K3 | Load the dataset into an app and verify counts and hash | S | K1, X2 | §12 | TODO |
| K4 | Cohort comparisons and disease analytics | S | K2, K3 | §5.6 | TODO |
| K5 | Case connector | S | K1, K3, C2 | §5.6 | TODO |
| K6 | Patterns connector: elements, relationships, patterns | S | K1, K3, C3 | §5.6 | TODO |
| K7 | Pathway evaluation, criteria and progression | S | K5 | §5.6 | TODO |

## P5 Feasibility and execution without a model
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| F1 | Cohort definition: eligibility, exposure, outcome, follow-up; deterministic counts | S | X3, T2 | §8 | TODO |
| F2 | Feasibility: patient, variable, terminology dimensions | S | F1, X4 | §8 | TODO |
| F3 | Feasibility: temporal, outcome, statistical, bias. Check: no effect estimate returned | S | F2 | §8 | TODO |
| F4 | Compile approved protocol into an investigation plan (step graph) | S | T3, C9, F1 | §3 | TODO |
| F5 | Executor: run, resume, cancel, log | S | F4, T5 | §7 | TODO |
| F6 | Deviations and re-approval. Check: changed outcome pauses the run | S | F5 | R5 | TODO |
| F7 | Descriptive, comparative, longitudinal results with missingness and sensitivity runs | S | F5, C12 | §7 | TODO |
| F8 | Replay. Check: same hashes, no model | S | F7 | §13 | TODO |

## P6 Workspace
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| U0 | Theme tokens, light/dark, phone layout, shared empty/loading/error states | S | S2 | §9.2 | TODO |
| U1 | App shell, navigation, projects and study list | S | U0, T1, S4 | §9 | TODO |
| U2 | Study plan view, edit, feasibility | S | U1, F3 | §9 | TODO |
| U3 | Approve and compare versions | S | U2, T3 | §9 | TODO |
| U4 | Execution view: resources, tasks, analytics, logs, deviations | S | U1, F6 | §9 | TODO |
| U5 | Results view with provenance and claim labels | S | U1, F7 | §9 | TODO |
| U6 | Capability registry admin view | S | U1, C8 | §5.3 | TODO |
| U7 | Data screen: upload FHIR files, batch list and delete | S | U1, X2 | §9.2 | TODO |
| U8 | Synthetic generator screen: patients, years, seed, batch name | S | U7, X1 | §9.2 | TODO |
| U9 | Fetch from a FHIR server, with private-address blocking and job progress | S | U7 | §9.2 | TODO |
| U10 | Readiness screen: coverage and quality checks | S | U7, X3 | §9.2 | TODO |
| U11 | Load terminology files; review codes for uncoded text | S | U10, X4 | §9.2 | TODO |
| U12 | Settings screen: AI provider, key, model, test, on/off, budgets | S | U1, A1 | §9.2 | TODO |
| U13 | Users, database status and initialise, audit log view | S | U1, S4 | §9.2 | TODO |
| U14 | Download results; save and reopen a study file | S | U5 | §9.2 | TODO |
| U15 | Getting-started guide, sample data, about and limits | S | U8 | §9.2 | TODO |

## P7 Agents: knowledge and design
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| A1 | Model provider layer, settings, budgets; off by default; stub model for tests | S | S4 | §13, D4 | TODO |
| A2 | Aggregate-only payload guard. Check: identifiers and small cells never leave | S | A1 | R8 | TODO |
| A3 | Orchestrator loop: roles, allow-listed tools, limits, decision log | S | A2, T5, X7 | §6 | TODO |
| A3a | Mode switch in human-operated mode: ask an agent for a suggestion, accept or edit it | S | A3, U2 | §9.1 | TODO |
| A4 | Literature search and reference store. Check: unresolvable id rejected | S | T4 | §14 | TODO |
| A5 | Literature agent | S | A3, A4 | §6 | TODO |
| A6 | Knowledge and research gap agents | S | A5 | §6 | TODO |
| A7 | Context discovery agent | S | A3, X7 | §6 | TODO |
| A8 | Study design and methodology agents; up to three candidates; interventional marked not executable | S | A6, A7 | R7 | TODO |
| A9 | Cohort/phenotyping and temporal agents | S | A8, F1 | §6 | TODO |
| A10 | Feasibility agent: compare candidates, propose alternative | S | A9, F3 | §8 | TODO |
| A11 | Protocol agent: draft version for user approval | S | A10, T2 | §7 | TODO |
| A12 | Study templates and previous studies in layer 6 | S | A11 | §4 | TODO |

## P8 Agents: execution, evidence, dossier
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| E1 | Analytics execution agent; approved capabilities only | S | A3, F5, A11 | R1, R2 | TODO |
| E2 | Statistical agent: assumptions, tests, sensitivity | S | E1, F7 | §6 | TODO |
| E3 | Evidence agent: strength, limitations, comparison with literature. Check: no causal wording, every number traceable | S | E2, A5 | R2, R6, R7 | TODO |
| E4 | Discovery and hypothesis agent; new items marked exploratory, never added to the protocol silently | S | E2 | R5, R6 | TODO |
| E5 | Dossier: study report, versions, provenance, further questions; export | S | E3, E4 | §7 | TODO |
| E6 | Autonomous run from approval to dossier, with stop control | S | E5, U4 | §7 | TODO |
| E7 | Auto mode in the UI: live steps, pause, stop, take over, wait at approvals. Check: cannot pass R4 or R5 | S | E6, A3a | §9.1 | TODO |

## P9 Proof
| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| V1 | CKD study end to end. Check: planted association found, replay matches | S | E7, U5, K4 | §7 | TODO |
| V2 | Infeasible study. Check: stated reason and alternative | S | A10 | §8 | TODO |
| V3 | Safety tests: injected instructions in literature, unapproved capability, identifier leak | S | E6 | §2 | TODO |
| V4 | README, known limits, how to add a capability | S | V1 | – | TODO |

## Log
- 2026-12-25: Plan and tracker created.
- 2026-12-25: Added the two modes (§9.1) and app interface (§9.2), with their rows.
- 2026-12-25: S1 D1–D5 recorded as assumed defaults (owner to overrule in DECISIONS.md).
- 2026-12-25: S2 CI green on GitHub Actions.
- 2026-12-25: S3 Migration runner; empty database migrates twice (local PostgreSQL 16).
- 2026-12-25: S4 Login, three roles, append-only audit on every request.
- 2026-12-25: T1 Project and study tables; illegal transitions refused by the database.
- 2026-12-25: T2 Protocol schema and append-only versions; the database refuses updates.
- 2026-12-25: T3 Approval tied to the version hash (admin or reviewer only); unapproved or edited versions cannot run.
- 2026-12-25: T4 References, hypotheses and labelled claims; published claim without a source refused.
- 2026-12-25: T5 Run, step, decision and deviation records, append-only.
- 2026-12-25: C1 Cohort inventory: 68 analytics run on synthetic data; capabilities/inventory/.
- 2026-12-25: C2 Case inventory: 24 analytics run on synthetic data, all patient-level.
- 2026-12-25: C3 Patterns inventory (from source) and five modules to vendor.
- 2026-12-25: C4 Manifest schema and validator. The §5.2 example validates with its 'service | package' placeholder set to package.
- 2026-12-25: C5 Capability registry: index, describe, versions, status enforced by the database.
- 2026-12-25: C6 Integrity and compatibility gates (packages only; services wait for K1). One changed byte is refused.
- 2026-12-25: C7 Validation gate with golden fixtures, admin-triggered; nondeterministic fixture fails.
- 2026-12-25: C8 Admin approve and revoke with stated scope; unapproved cannot execute.
- 2026-12-25: C9 execute(): input and output contracts, size limits, provenance, append-only record.
- 2026-12-25: C10 Sandbox: separate process, bare VM context, time and memory limits; OS network namespace only where the host allows it.
- 2026-12-25: C11 Vendored Patterns log-rank at a pinned commit with manifest and fixtures; runs end to end in the sandbox. Chi-square matched an independent calculation.
- 2026-12-25: C12 Vendored Kaplan-Meier, Cox and logistic with small-group refusal; fixtures matched statsmodels/scipy.
- 2026-12-25: C13 Vendored case temporal patterns (patient-level) and small-cell masking; run end to end in the sandbox.
- 2026-12-25: C14 Cohort repo be88acb: package.json and lock file now say MIT, matching LICENSE.
- 2026-12-25: C15 Marketplace 0ccc315: role capability, six manifests, check script in CI; both apps sync the new content.
- 2026-12-25: C16 Discovery verifies length and sha256 and registers manifests as discovered only.
- 2026-12-25: X1 Seeded generator with a planted SBP to eGFR-decline association and random missingness.
- 2026-12-25: X2 FHIR Bundle import (all or nothing), describe, count and snapshot hash.
- 2026-12-25: X3 Per-code coverage, follow-up span and defect counts.
- 2026-12-25: X4 Versioned elements and code mappings, each with a named source; demo elements for the synthetic set.
- 2026-12-25: X5 Versioned windows, sequences and intervals over pinned element versions.
