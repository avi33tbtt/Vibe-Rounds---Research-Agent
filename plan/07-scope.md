# Releases, decisions, out of scope, open points

[Index](../PLAN.md)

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
