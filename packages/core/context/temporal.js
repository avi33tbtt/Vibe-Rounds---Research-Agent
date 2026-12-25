// Temporal context registry: windows, sequences, intervals. Definitions only; code that runs them comes later.
const { withTransaction } = require('../../../db/pool');
const { validate } = require('../capability/schema');
const { getElement } = require('./terminology');

const days = { type: 'integer', minimum: -36500, maximum: 36500 };
const ref = { type: 'string', pattern: '^[a-z][a-z0-9_]{1,63}@[1-9][0-9]*$' };
const shape = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });

const SHAPES = {
  // Days relative to an anchor event.
  window: shape({ anchor: ref, fromDay: days, toDay: days }, ['anchor', 'fromDay', 'toDay']),
  // Elements in order, each within maxGapDays of the one before.
  sequence: shape({ steps: { type: 'array', minItems: 2, maxItems: 10, items: ref },
    maxGapDays: { type: 'integer', minimum: 1, maximum: 36500 } }, ['steps', 'maxGapDays']),
  // From the start element to the end element.
  interval: shape({ start: ref, end: ref, minDays: days, maxDays: days }, ['start', 'end']),
};

async function checkDefinition(db, kind, definition) {
  if (!Object.hasOwn(SHAPES, kind)) throw new Error(`unknown kind: ${kind}`);
  const errors = validate(SHAPES[kind], definition, 'definition');
  if (errors.length) throw new Error(errors.join('; '));
  const [low, high] = kind === 'window' ? [definition.fromDay, definition.toDay] : [definition.minDays, definition.maxDays];
  if (low !== undefined && high !== undefined && low > high) throw new Error('the lower bound is after the upper bound');
  // Elements are pinned, so a later version cannot change what this means.
  const refs = [definition.anchor, definition.start, definition.end, ...(definition.steps || [])].filter(Boolean);
  for (const r of refs) await getElement(db, r);
}

const registerContext = (pool, { contextId, kind, name, definition, source }) => withTransaction(pool, async (client) => {
  await checkDefinition(client, kind, definition);
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`temporal:${contextId}`]);
  return (await client.query(
    `INSERT INTO temporal_context (context_id, version, kind, name, definition, source)
     SELECT $1, coalesce(max(version), 0) + 1, $2, $3, $4, $5 FROM temporal_context WHERE context_id = $1 RETURNING *`,
    [contextId, kind, name, JSON.stringify(definition), source])).rows[0];
});

const SELECT = 'SELECT context_id AS "contextId", version, kind, name, definition, source FROM temporal_context t';
const LATEST = 't.version = (SELECT max(version) FROM temporal_context x WHERE x.context_id = t.context_id)';

async function getContext(db, contextRef) {
  const [id, version] = String(contextRef).split('@');
  const r = await db.query(`${SELECT} WHERE t.context_id = $1 AND ${version ? 't.version = $2' : LATEST}`,
    version ? [id, Number(version)] : [id]);
  if (!r.rows[0]) throw new Error(`no such temporal context: ${contextRef}`);
  return r.rows[0];
}

const searchContexts = async (db, query) => (await db.query(
  `${SELECT} WHERE ${LATEST} AND strpos(lower(t.context_id || ' ' || t.name || ' ' || t.kind), lower($1)) > 0
   ORDER BY t.context_id`, [query])).rows;

module.exports = { registerContext, getContext, searchContexts, checkDefinition };
