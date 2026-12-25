# Architecture, stack, security

[Index](../PLAN.md)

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

## 13. Reproducibility and security
- Pin protocol, resources, capabilities, data snapshot, model and prompts per run. Replay recomputes numbers without a model and must match.
- Model text is not reproducible; it is stored as produced and labelled.
- Login, roles (admin, researcher, reviewer), append-only audit.
- Service accounts for connectors, secrets outside the database and repo.
- Literature text and Marketplace content are untrusted data, never instructions.
- Budgets per study: model calls, capability runs, time.
