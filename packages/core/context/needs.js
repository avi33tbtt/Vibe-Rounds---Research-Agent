// Reads what a content item needs (PLAN §19): coded fields with units, app analytics and modules. The item is
// data: nothing in it is run. An item that yields nothing says why.
const { withTransaction } = require('../../../db/pool');
const { currentItems } = require('./content');
const { resolveCode } = require('./terminology');

const SYSTEMS = {
  snomed: 'http://snomed.info/sct', loinc: 'http://loinc.org', icd10: 'http://hl7.org/fhir/sid/icd-10',
  rxnorm: 'http://www.nlm.nih.gov/research/umls/rxnorm',
};
const UNIT_EXTENSIONS = ['http://hl7.org/fhir/StructureDefinition/elementdefinition-allowedUnits',
  'http://hl7.org/fhir/StructureDefinition/questionnaire-unit'];

const list = (v) => (Array.isArray(v) ? v : []);
const system = (s) => SYSTEMS[s.toLowerCase().replace(/-/g, '')] || s;

// The units a FHIR element states, or a plain `unit` beside the code.
function unitOf(o) {
  if (typeof o.unit === 'string') return o.unit;
  for (const e of list(o.extension)) {
    if (!UNIT_EXTENSIONS.includes(e.url)) continue;
    const c = e.valueCoding || list(e.valueCodeableConcept?.coding)[0];
    if (c?.code) return String(c.code);
  }
  return null;
}

// Every coded thing in the item. `generator` blocks describe made-up data, not what the item needs.
function codedFields(body) {
  const out = [];
  const add = (field, sys, code, unit) => out.push({ field, system: system(sys), code: String(code), unit, reason: null });
  // A field is named by the nearest thing around the code that has a name, else by the key holding it.
  const walk = (v, key, owner, unit) => {
    if (Array.isArray(v)) return v.forEach((x) => walk(x, key, owner, unit));
    if (!v || typeof v !== 'object') return;
    const own = v.linkId || v.id || v.name || v.item;
    const named = own ? String(own) : owner;
    const name = named || key;
    const here = unitOf(v) || unit;
    if (typeof v.system === 'string' && typeof v.code === 'string' && !v.system.includes('unitsofmeasure')) add(name, v.system, v.code, here);
    for (const k of ['loinc', 'snomed', 'icd10']) if (typeof v[k] === 'string') add(name, k, v[k], here);
    list(v.rxnorm).forEach((c) => add(name, 'rxnorm', c, null));
    for (const [k, child] of Object.entries(v)) {
      if (!['generator', 'extension', 'rxnorm'].includes(k)) walk(child, k, named, here);
    }
  };
  // The item's own id names no field.
  for (const [k, child] of Object.entries(body)) if (k !== 'generator') walk(child, k, null, null);
  return out;
}

// Questions and fields that record something but carry no code cannot be research variables.
function uncodedFields(role, body) {
  const out = [];
  const miss = (field) => out.push({ field: String(field), system: null, code: null, unit: null, reason: 'no code' });
  const questions = (items) => list(items).forEach((q) => {
    if (q.type !== 'group' && q.type !== 'display' && !list(q.code).length) miss(q.linkId || q.text);
    questions(q.item);
  });
  if (role === 'form') questions(body.item);
  if (role === 'emr-form') {
    for (const s of list(body.sections)) for (const f of list(s.fields)) if (!f.code?.code) miss(f.id || f.label);
  }
  return out;
}

const caseRefs = (ids) => ids.filter(Boolean).map((id) => ({ app: 'case', id: String(id) }));
const cohortId = (module, name) => `${module}_${name}`.replace(/-/g, '_');

// role -> the app analytics and modules the item names.
const NAMED = {
  template: (b) => ({ analytics: caseRefs(list(b.steps).map((s) => s.analytic)) }),
  profile: (b) => ({
    analytics: caseRefs(['summary', 'charts', 'drillCodes'].flatMap((k) => list(b[k]))
      .flatMap((x) => (x.from ? list(x.from).map((f) => f.analytic) : [x.analytic]))),
    modules: [b.template],
  }),
  'disease-module': (b) => ({
    analytics: list(b.analytics).map((a) => ({ app: 'cohort', id: cohortId(b.key, a) })),
    modules: list(b.includes),
  }),
  analytic: (b) => ({
    analytics: list(b.runsAs).map((a) => (b.scope === 'cohort'
      ? { app: 'cohort', id: cohortId(b.requires, a) } : { app: 'case', id: String(a) })),
    modules: b.requires ? [b.requires] : [],
  }),
  'form-rules': () => ({ analytics: [{ app: 'package', id: 'clinical_threshold_rules' }] }),
};

const NOTHING = {
  capability: 'a capability manifest says what can be computed, not what to look at',
  'form-package': 'a list of files, each indexed on its own',
};

function needsOf(item) {
  const none = (reason) => ({ analytics: [], modules: [], variables: [], reason });
  if (!item.usable) return none(item.reason);
  if (Object.hasOwn(NOTHING, item.role)) return none(NOTHING[item.role]);
  const named = NAMED[item.role]?.(item.body) || {};
  const seen = new Set();
  const variables = [...codedFields(item.body), ...uncodedFields(item.role, item.body)].filter((v) => {
    const key = JSON.stringify([v.system, v.code, v.unit, v.reason && v.field]);
    return !seen.has(key) && seen.add(key);
  });
  const analytics = [...new Map((named.analytics || []).map((a) => [`${a.app}/${a.id}`, a])).values()];
  const modules = [...new Set((named.modules || []).filter(Boolean).map(String))];
  const reason = analytics.length || modules.length || variables.some((v) => !v.reason)
    ? null : 'names no coded field, analytic or module';
  return { analytics, modules, variables, reason };
}

// Records the needs of every current item not yet read.
async function readNeeds(pool) {
  const items = await currentItems(pool);
  return withTransaction(pool, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('content_needs'))");
    let read = 0;
    for (const item of items) {
      if ((await client.query('SELECT 1 FROM content_needs WHERE item_pk = $1', [item.id])).rowCount) continue;
      const n = needsOf(item);
      await client.query('INSERT INTO content_needs (item_pk, analytics, modules, reason) VALUES ($1,$2,$3,$4)',
        [item.id, JSON.stringify(n.analytics), JSON.stringify(n.modules), n.reason]);
      for (const v of n.variables) {
        await client.query('INSERT INTO content_variable (item_pk, field, system, code, unit, reason) VALUES ($1,$2,$3,$4,$5,$6)',
          [item.id, v.field, v.system, v.code, v.unit, v.reason]);
      }
      read += 1;
    }
    return { read, total: items.length };
  });
}

// The research variables of the current content: one per code and unit, with the items that state it and the
// registered elements it means.
async function variables(db) {
  const ids = (await currentItems(db)).map((i) => i.id);
  const { rows } = await db.query(
    `SELECT v.system, v.code, v.unit, array_agg(DISTINCT c.item_id ORDER BY c.item_id) AS items,
            bool_and(c.draft) AS "draftOnly"
     FROM content_variable v JOIN content_item c ON c.id = v.item_pk
     WHERE v.item_pk = ANY($1) AND v.reason IS NULL GROUP BY 1,2,3 ORDER BY 1,2,3`, [ids]);
  for (const row of rows) row.elements = (await resolveCode(db, row)).map((e) => `${e.elementId}@${e.version}`);
  return rows;
}

module.exports = { needsOf, readNeeds, variables };
