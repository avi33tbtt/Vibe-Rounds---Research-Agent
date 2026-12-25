# P4A Context-driven research (patient and population)

[Index](../TRACKER.md) · [Log](../log/P4A.md)

| ID | Task and check | Size | Needs | Ref | Status |
|---|---|---|---|---|---|
| M1 | Content index over every verified Marketplace item (FHIR and EMR lists): id, version, checksum, role, draft. Check: unknown role or format is listed as unusable with a reason | S | C16, X6 | §19 | DONE |
| M2 | Read each item's needs (data codes, units, analytics, required modules) and register every coded field as a research variable. Check: every current item yields needs or a stated reason; a form with no analytic still yields variables | S | M1, X4 | §19 | DONE |
| M3 | Resolver: match needs to approved capabilities and dataset coverage; ready, partial or blocked. Check: unapproved capability means blocked | S | M2, C8, X3 | §19, R1 | DONE |
| M4 | Run an item on a population through app capabilities. Check: provenance holds content and capability checksums | S | M3, K2, K3, K8 | §19 | TODO |
| M5 | Run an item on one patient; fill a form from records. Check: output marked patient-level and kept from models | S | M3, K5 | §19, R8 | TODO |
| M6 | Patient research data: timeline, trends, items with no record, similar patients. Check: groups under 5 masked | S | M5, F1, C13 | §19 | TODO |
| M7 | Zero-code check: add a trial item to a test Marketplace. Check: it is indexed, resolved and runs on both scopes with no code change | S | M4, M5 | §19 | TODO |
| M8 | Agents search and select indexed items. Check: text inside an item cannot act as an instruction | S | M3, X7, A3 | §19, §13 | TODO |
| M9 | Patient view and context list screens | S | M6, U1 | §19, §9 | TODO |
