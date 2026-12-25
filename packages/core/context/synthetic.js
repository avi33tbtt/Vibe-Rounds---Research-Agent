// Synthetic FHIR R4 data: type 2 diabetes, most with chronic kidney disease (D5). Same seed and size give the
// same bundle. Every value is invented. The planted association is for testing the engine, not a clinical claim.
// Codes are demo codes copied from the Cohort app's terminology.js (VibeRounds-Clinical-Analytics-App, b9f9963).

const SYSTEMS = { snomed: 'http://snomed.info/sct', loinc: 'http://loinc.org', rxnorm: 'http://www.nlm.nih.gov/research/umls/rxnorm' };
const CODES = {
  t2dm: ['snomed', '44054006', 'Diabetes mellitus type 2'],
  ckd: ['snomed', '709044004', 'Chronic kidney disease'],
  hypertension: ['snomed', '38341003', 'Hypertensive disorder'],
  egfr: ['loinc', '33914-3', 'eGFR', 'mL/min/{1.73_m2}'],
  sbp: ['loinc', '8480-6', 'Systolic blood pressure', 'mm[Hg]'],
  hba1c: ['loinc', '4548-4', 'Hemoglobin A1c', '%'],
  metformin: ['rxnorm', '861007', 'Metformin 500 MG Oral Tablet'],
  losartan: ['rxnorm', '979492', 'Losartan Potassium 50 MG Oral Tablet'],
};

// What is planted: baseline SBP at or above the threshold loses eGFR faster. Missing values are random.
const PLANTED = {
  exposure: 'baseline systolic blood pressure >= 140', outcome: 'eGFR change per year',
  sbpThreshold: 140, slopeExposed: -5, slopeUnexposed: -1.5,
  missing: { egfr: 0.08, sbp: 0.08, hba1c: 0.3, neverHba1c: 0.05 },
};

const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

function mulberry32(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const coding = (key) => {
  const [system, code, display] = CODES[key];
  return { coding: [{ system: SYSTEMS[system], code, display }], text: display };
};

// years: follow-up per patient in half-yearly visits; without it, 2 to 3.5 years at random.
function generate({ patients = 600, seed = 20261225, years } = {}) {
  const rand = mulberry32(seed);
  const normal = (mean, sd) => mean + sd * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const entry = [];
  const add = (resource) => entry.push({ resource });

  for (let i = 1; i <= patients; i += 1) {
    const id = `syn-${seed}-${i}`;
    const subject = { reference: `Patient/${id}` };
    const start = Date.UTC(2020, 0, 1) + Math.floor(rand() * 365) * DAY;
    const age = 40 + Math.floor(rand() * 40);
    add({ resourceType: 'Patient', id, gender: rand() < 0.5 ? 'female' : 'male',
      birthDate: iso(start - Math.floor((age + rand()) * 365.25) * DAY) });

    const ckd = rand() < 0.75;
    const sbpBase = normal(138, 14);
    const condition = (key, n) => add({ resourceType: 'Condition', id: `${id}-c${n}`, subject, code: coding(key), onsetDateTime: iso(start) });
    condition('t2dm', 1);
    if (ckd) condition('ckd', 2);
    if (sbpBase >= PLANTED.sbpThreshold) condition('hypertension', 3);
    const med = (key, n) => add({ resourceType: 'MedicationRequest', id: `${id}-m${n}`, status: 'active', intent: 'order',
      subject, medicationCodeableConcept: coding(key), authoredOn: iso(start) });
    if (rand() < 0.7) med('metformin', 1);
    if (rand() < 0.4) med('losartan', 2);

    const egfrBase = ckd ? normal(52, 6) : normal(82, 8);
    const slope = sbpBase >= PLANTED.sbpThreshold ? PLANTED.slopeExposed : PLANTED.slopeUnexposed;
    const hasHba1c = rand() >= PLANTED.missing.neverHba1c;
    const visits = years ? years * 2 + 1 : 5 + Math.floor(rand() * 4); // half-yearly
    for (let v = 0; v < visits; v += 1) {
      const when = start + v * 182 * DAY;
      const observe = (key, value) => add({ resourceType: 'Observation', id: `${id}-o${v}-${key}`, status: 'final', subject,
        code: coding(key), effectiveDateTime: iso(when),
        valueQuantity: { value: Math.round(value * 10) / 10, unit: CODES[key][3] } });
      // Baseline values are always recorded, so exposure and starting point are known.
      const kept = (key) => v === 0 || rand() >= PLANTED.missing[key];
      const egfr = egfrBase + slope * (v / 2) + normal(0, 2.5);
      const sbp = v === 0 ? sbpBase : sbpBase + normal(0, 6);
      if (kept('egfr')) observe('egfr', Math.max(5, egfr));
      if (kept('sbp')) observe('sbp', sbp);
      if (hasHba1c && rand() >= PLANTED.missing.hba1c) observe('hba1c', Math.max(4.5, normal(7.4, 0.9)));
    }
  }
  return { resourceType: 'Bundle', type: 'collection', entry };
}

module.exports = { generate, CODES, SYSTEMS, PLANTED };
