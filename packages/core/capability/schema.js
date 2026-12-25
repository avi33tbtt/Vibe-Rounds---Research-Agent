// A small JSON Schema subset, so no new dependency. An unknown keyword is an error, never ignored.
const KEYWORDS = new Set(['$schema', '$id', 'title', 'description', 'type', 'properties', 'required',
  'additionalProperties', 'items', 'enum', 'const', 'pattern', 'minLength', 'minItems', 'maxItems',
  'minimum', 'maximum', 'anyOf']);
const TYPES = ['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isType = (v, t) => ({
  object: isObject(v), array: Array.isArray(v), string: typeof v === 'string', boolean: typeof v === 'boolean',
  number: typeof v === 'number' && Number.isFinite(v), integer: Number.isInteger(v), null: v === null,
}[t]);

// Problems with the schema itself.
function checkSchema(s, at = 'schema') {
  if (!isObject(s)) return [`${at}: must be an object`];
  const errors = Object.keys(s).filter((k) => !KEYWORDS.has(k)).map((k) => `${at}: unsupported keyword ${k}`);
  if (s.type !== undefined && ![].concat(s.type).every((t) => TYPES.includes(t))) errors.push(`${at}: unknown type`);
  for (const [k, v] of Object.entries(s.properties || {})) errors.push(...checkSchema(v, `${at}.${k}`));
  if (s.items !== undefined) errors.push(...checkSchema(s.items, `${at}[]`));
  if (isObject(s.additionalProperties)) errors.push(...checkSchema(s.additionalProperties, `${at}.*`));
  (s.anyOf || []).forEach((v, i) => errors.push(...checkSchema(v, `${at}|${i}`)));
  return errors;
}

// Problems with a value against a schema that passed checkSchema.
function validate(s, v, at = 'value') {
  if (s.anyOf && !s.anyOf.some((o) => validate(o, v, at).length === 0)) return [`${at}: matches no allowed form`];
  if (s.type !== undefined && ![].concat(s.type).some((t) => isType(v, t))) return [`${at}: must be ${s.type}`];
  const errors = [];
  if (s.const !== undefined && v !== s.const) errors.push(`${at}: must be ${s.const}`);
  if (s.enum && !s.enum.includes(v)) errors.push(`${at}: must be one of ${s.enum.join(', ')}`);
  if (typeof v === 'string') {
    if (s.minLength !== undefined && v.length < s.minLength) errors.push(`${at}: too short`);
    if (s.pattern && !new RegExp(s.pattern).test(v)) errors.push(`${at}: wrong format`);
  }
  if (typeof v === 'number') {
    if (s.minimum !== undefined && v < s.minimum) errors.push(`${at}: below minimum`);
    if (s.maximum !== undefined && v > s.maximum) errors.push(`${at}: above maximum`);
  }
  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < s.minItems) errors.push(`${at}: too few items`);
    if (s.maxItems !== undefined && v.length > s.maxItems) errors.push(`${at}: too many items`);
    if (s.items) v.forEach((x, i) => errors.push(...validate(s.items, x, `${at}[${i}]`)));
  }
  if (isObject(v)) {
    for (const k of s.required || []) if (!Object.hasOwn(v, k)) errors.push(`${at}.${k}: required`);
    for (const [k, x] of Object.entries(v)) {
      if (s.properties && Object.hasOwn(s.properties, k)) errors.push(...validate(s.properties[k], x, `${at}.${k}`));
      else if (s.additionalProperties === false) errors.push(`${at}.${k}: not allowed`);
      else if (isObject(s.additionalProperties)) errors.push(...validate(s.additionalProperties, x, `${at}.${k}`));
    }
  }
  return errors.slice(0, 20);
}

module.exports = { checkSchema, validate };
