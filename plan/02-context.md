# Context layers, data access, literature

[Index](../PLAN.md)

## 4. Six context layers
The orchestrator can search and compose all six through one interface: `search(layer, query)` and `get(id@version)`.

| # | Layer | Holds | Registry |
|---|---|---|---|
| 1 | Clinical element and terminology | FHIR, SNOMED CT, LOINC, RxNorm, local codes, concepts, mappings | element registry; terminology and mapping registry |
| 2 | Temporality | events, sequences, intervals, trajectories, time windows | temporal context registry |
| 3 | Contextual forms | clinical definitions, variables, relationships, rules | contextual forms registry (VCEI forms via Marketplace) |
| 4 | Case and cohort analytics | phenotyping, cohort, statistical and longitudinal methods | capability registry |
| 5 | Patient and population data | records, populations, data quality, provenance | data adapters |
| 6 | Study and scientific knowledge | literature, previous studies, established knowledge, gaps, protocols, designs, study templates | knowledge store |

## 12. Data access
Records are reached only through adapters with one interface: `describe`, `count`, `coverage`, `snapshot`. First adapter: a synthetic FHIR dataset held here. Apps reached as services must hold the same dataset: the engine imports it into each and records its hash; a mismatch in patient counts stops the run.

## 14. Literature sources
Public APIs such as PubMed E-utilities and Europe PMC. Store identifiers (PMID, DOI), retrieval date and query. A reference that does not resolve cannot support a claim; a claim must point to the retrieved text it rests on. Show when only an abstract was read. Send no patient data in queries.
