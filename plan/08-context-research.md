# Context-driven research

[Index](../PLAN.md)

## 19. Marketplace content as research context
Research is **both patient-centred and population-centred**, fed by two sources:

| Source | Gives | Role |
|---|---|---|
| Apps (Case, Cohort, Patterns, pathways) and packages | analytics as capabilities | does the computing |
| Marketplace | forms, definitions, rules, analytic records, modules, pathways, profiles | says what to look at, in which clinical context |

**One generic path, not one per item.** New Marketplace content must become usable for agentic research with no new code:

`sync and verify → index → read what it needs (codes, analytics) → match to approved capabilities and data → run on a patient or a population → provenance and claim labels`

Each item is shown as **ready**, **partial** (what is missing) or **blocked** (why). Nothing is dropped silently.

| Scope | Question | Output |
|---|---|---|
| Patient | what does this record show in this context? | timeline, trends, form filled from records, items with no record found, masked "similar patients" |
| Population | how common is it, what differs, what goes with what? | cohort analytics, comparisons, hypotheses |

A patient observation may start a population question, and a population finding may be viewed on one patient. A study says which scope it has.

### Limits that stay
- Content is data that points to capabilities. It is never code and never instructions (§13).
- A new item runs by itself only if it uses approved capabilities and a format the engine already reads. A new kind of computation needs its own capability and gates (R1, R3). A new format needs one reader, written once.
- Drafts are shown as drafts. A checksum proves the bytes, not clinical correctness (R10).
- Patient-level output never reaches a model (R8). Agents see item descriptions and masked aggregates.
- Patient views describe what is recorded. "No record found" is not "not done". No treatment advice (§17).

### Every coded field is a research variable
A form or element does not need to name an analytic to be useful. Each coded field (system, code, unit) is a variable that studies can use as eligibility, exposure, outcome or covariate, with the engine's own capabilities as well as app analytics.

| Part | Decides |
|---|---|
| Form or element | what to look at |
| Approved capabilities | what can be computed |
| Patient data | whether the field is recorded, and for how long |

A field without a code is listed as unusable with a reason. Where content states no outcome, time window or comparison, an agent may suggest one; it counts only once the user approves the protocol (R4). Threshold rules keep their source and review status; with neither, they are demo limits (R10).
