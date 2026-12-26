# Tracker

Plan: [PLAN.md](PLAN.md). Prototype, synthetic data only.

## Rules
- **"do next"**: do exactly one row, the first `TODO` whose Needs are all `DONE`, then stop.
- Read only this file, the phase file of the first phase that has a ready row, and the plan file holding the sections the row names.
- The letter of a task id names its phase. Open another phase file only to check a Need from it.
- Size S: about 250 changed source lines and 120 of test. Split an M or L row in its phase file before building it.
- `DONE` only when the check passed. Add one line to that phase's log file, and update the count below.
- Commit message starts with the row id.
- Changes in another repo are their own rows, marked in Task.
- Ask the owner before a new dependency. No invented clinical content. Never skip a rule in plan §2.

Status: `TODO` `DONE` `BLOCKED`

## Phases
| Phase | Ids | Done | Tasks | Log |
|---|---|---|---|---|
| P0 Setup | S | 4/4 | [tracker/P0.md](tracker/P0.md) | [log/P0.md](log/P0.md) |
| P1 Study core | T | 5/5 | [tracker/P1.md](tracker/P1.md) | [log/P1.md](log/P1.md) |
| P2 Capability infrastructure | C | 16/16 | [tracker/P2.md](tracker/P2.md) | [log/P2.md](log/P2.md) |
| P3 Data and context layers | X | 8/8 | [tracker/P3.md](tracker/P3.md) | [log/P3.md](log/P3.md) |
| P4 Service connectors | K | 8/8 | [tracker/P4.md](tracker/P4.md) | [log/P4.md](log/P4.md) |
| P4A Context-driven research | M | 9/9 | [tracker/P4A.md](tracker/P4A.md) | [log/P4A.md](log/P4A.md) |
| P5 Feasibility and execution without a model | F | 8/8 | [tracker/P5.md](tracker/P5.md) | [log/P5.md](log/P5.md) |
| P6 Workspace | U | 16/16 | [tracker/P6.md](tracker/P6.md) | [log/P6.md](log/P6.md) |
| P7 Agents: knowledge and design | A | 13/13 | [tracker/P7.md](tracker/P7.md) | [log/P7.md](log/P7.md) |
| P8 Agents: execution, evidence, dossier | E | 7/7 | [tracker/P8.md](tracker/P8.md) | [log/P8.md](log/P8.md) |
| P9 Proof | V | 4/4 | [tracker/P9.md](tracker/P9.md) | [log/P9.md](log/P9.md) |
| P10 Code meaning | G | 0/4 | [tracker/P10.md](tracker/P10.md) | [log/P10.md](log/P10.md) |
