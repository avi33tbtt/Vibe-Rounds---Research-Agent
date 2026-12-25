# Agents, workflow, feasibility

[Index](../PLAN.md)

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
