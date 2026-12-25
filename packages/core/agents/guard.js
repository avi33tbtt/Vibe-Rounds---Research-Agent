// What may be sent to a model (R8). A payload is allow-listed: every key and type is declared by a shape,
// anything undeclared is refused, small counts are masked, and text is checked for identifiers.
//
// Shapes: { text: maxLength } | { code: true } | { count: true } | { number: true } | { flag: true }
//         { oneOf: [...] } | { list: shape, max } | { object: { key: shape } } | a function(value) -> shape
// A key ending in "?" is optional.
const { assertModelSafe } = require('../context/patient');

const SMALL = '<5';
const CODE = /^[A-Za-z0-9 ._:/|^@+-]{0,200}$/;
const IDENTIFIERS = [
  /\bPatient\/[\w.-]+/i,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i,
  /[\w.+-]+@[\w-]+\.[\w.-]+/,
];

const refuse = (path, why) => { throw new Error(`not allowed to leave: ${path || 'payload'} ${why}`); };

// outbound: mask counts and look for identifiers. A model's reply is checked for shape only.
function check(shape, value, { outbound = true, strings = [] } = {}, path = '') {
  if (typeof shape === 'function') shape = shape(value);
  if (!shape) refuse(path, 'has no declared shape');
  const text = (max) => {
    if (typeof value !== 'string' || value.length > max) refuse(path, `is not text of up to ${max} characters`);
    if (outbound && IDENTIFIERS.some((p) => p.test(value))) refuse(path, 'looks like it holds an identifier');
    strings.push(value);
    return value;
  };
  if (shape.text) return text(shape.text);
  if (shape.code) { text(200); if (!CODE.test(value)) refuse(path, 'is not a code'); return value; }
  if (shape.count) {
    if (value === null || value === SMALL) return value;
    if (!Number.isInteger(value) || value < 0) refuse(path, 'is not a count');
    return outbound && value > 0 && value < 5 ? SMALL : value;
  }
  if (shape.number) { if (value !== null && !Number.isFinite(value)) refuse(path, 'is not a number'); return value; }
  if (shape.flag) { if (typeof value !== 'boolean') refuse(path, 'is not true or false'); return value; }
  if (shape.oneOf) { if (!shape.oneOf.includes(value)) refuse(path, `is not one of ${shape.oneOf.join(', ')}`); return value; }
  if (shape.list) {
    if (!Array.isArray(value) || value.length > (shape.max ?? 200)) refuse(path, 'is not a list of the allowed size');
    return value.map((v, i) => check(shape.list, v, { outbound, strings }, `${path}[${i}]`));
  }
  if (shape.object) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) refuse(path, 'is not an object');
    const fields = new Map(Object.entries(shape.object).map(([k, s]) => [k.replace(/\?$/, ''), { s, optional: k.endsWith('?') }]));
    for (const key of Object.keys(value)) if (!fields.has(key)) refuse(path, `has a field that is not allowed: ${key.slice(0, 40)}`);
    const out = {};
    for (const [key, { s, optional }] of fields) {
      if (value[key] === undefined) { if (!optional) refuse(path, `is missing ${key}`); continue; }
      out[key] = check(s, value[key], { outbound, strings }, path ? `${path}.${key}` : key);
    }
    return out;
  }
  return refuse(path, 'has an unknown shape');
}

// Refuses any word that is a patient id or patient identifier held in a dataset.
async function noKnownIdentifiers(db, strings) {
  const words = [...new Set(strings.flatMap((s) => s.split(/[^A-Za-z0-9._-]+/))
    .map((w) => w.replace(/^\.+|\.+$/g, '')).filter((w) => w.length >= 3 && /\d/.test(w)))];
  if (!words.length) return;
  const { rows } = await db.query(
    `SELECT 1 FROM fhir_resource WHERE patient_id = ANY($1)
     UNION ALL SELECT 1 FROM fhir_resource r, jsonb_array_elements(CASE jsonb_typeof(r.body->'identifier')
       WHEN 'array' THEN r.body->'identifier' ELSE '[]'::jsonb END) i
       WHERE r.resource_type = 'Patient' AND i->>'value' = ANY($1) LIMIT 1`, [words]);
  if (rows.length) refuse('payload', 'names a patient held in a dataset');
}

async function guard(db, shape, value) {
  assertModelSafe(value);
  const strings = [];
  const clean = check(shape, value, { strings });
  await noKnownIdentifiers(db, strings);
  return clean;
}

module.exports = { guard, check, SMALL };
