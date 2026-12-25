# Log: P4A Context-driven research

- 2026-12-25: Added §19 and rows M1–M9 (patient- and population-centred research from Marketplace content).
- 2026-12-25: §19 and M2: every coded form or element field is a research variable.
- 2026-12-25: M1 Both Marketplace lists indexed after size and checksum checks, with role, version, draft flag and a reason for anything unusable; run on the real Marketplace.
- 2026-12-25: M2 Needs (coded fields with units, analytics, modules) read from every current item, with a reason where none; 130 research variables from the real Marketplace.
- 2026-12-25: M3 Items matched to approved capabilities, dataset codes and units, and modules. Real content: 6 partial, 32 blocked, none ready, as service capabilities cannot pass the gates yet (row K8 added; M4 needs it).
- 2026-12-25: M4 Population run of an item through approved service capabilities; provenance holds content, capability and snapshot checksums; run on the real Cohort app with the ckd and dm2 modules.
- 2026-12-25: M5 One patient: form fields filled from the record and case analytics run, all marked patient-level and refused by assertModelSafe; checked on the real Case app.
- 2026-12-25: M7 Trial items added to a test Marketplace were indexed, resolved and run on both scopes with no per-item code; a trial form added to a copy of the real Marketplace did the same. Added generic masked field coverage so an item with no app analytic has a population result.
- 2026-12-25: M6 Patient view: timeline, per-unit trends, fields with no record for an item, and similar patients as counts and medians only, with groups under 5 masked.
- 2026-12-25 M9 Context list per dataset with each item's status and gaps; patient search and view, marked patient-level. Unrecorded fields are listed for the item chosen.
- 2026-12-25 M8 Items reach the model as handle, role, readiness and codes of known systems only; selections are pinned from the index.
