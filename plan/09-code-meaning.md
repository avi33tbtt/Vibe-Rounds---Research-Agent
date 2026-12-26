## §20 Code meaning (hierarchy)

Synthetic data only. Added 2026-12-27.

**Problem.** A study concept is an element with a listed set of codes. Matching is exact, plus one manual
mapping step. A patient coded with a subtype that is not listed is left out of index, exposure, outcome,
inclusion and exclusion.

**Plan.** Expand the element, not the engine:
1. Load "is a" links (system, child, parent, source file). No terminology content in the repo; the user
   holds the licence. Tests use made-up codes.
2. From an element, make a **new element** (for example `t2dm-subtypes`) holding its codes and everything
   under them, with a source naming the parent version and the link file. The user previews and confirms.
3. Feasibility warns when the data holds codes under a study concept that the element does not list.

**Why a new element id.** A new version of the same element would become the latest one and could change
a study that names it without a version.

**Rules.** Never expand across code systems. Keep the unit of the element. A system with no links says
"exact only". Existing elements and approved studies do not change.

**Same idea in the other apps:** `docs/HIERARCHY_PLAN.md` in the Cohort repo.
