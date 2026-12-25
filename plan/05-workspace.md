# Workspace, modes, app interface

[Index](../PLAN.md)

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
