# Vision, rules, Study

[Index](../PLAN.md)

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
