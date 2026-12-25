// How a cohort becomes a capability's inputs, chosen by the shape of its declared inputs. Patient-level rows
// go into the capability and are not stored.
const DAY = 86_400_000;

// [days from index to the event or to the last measurement, event 0 or 1]
const time = (r) => {
  const end = r.outcome.event || r.outcome.until;
  return [Math.round((Date.parse(end) - Date.parse(r.index)) / DAY), r.outcome.event ? 1 : 0];
};

const FEEDS = {
  times: (rows) => ({ times: rows.map(time) }),
  groups: (rows) => ({
    first: rows.filter((r) => r.exposed).map(time), second: rows.filter((r) => !r.exposed).map(time),
  }),
  survivalRows: (rows) => ({ rows: rows.map((r) => {
    const [days, event] = time(r);
    return { days, event, x: [r.exposed ? 1 : 0] };
  }) }),
  binaryRows: (rows) => ({ rows: rows.map((r) => ({ x: [r.exposed ? 1 : 0], y: Boolean(r.outcome.event) })) }),
};

function feedFor(manifest) {
  const names = Object.keys(manifest.inputs).sort().join();
  if (manifest.integration !== 'package') return null;
  if (names === 'times') return 'times';
  if (names === 'first,second') return 'groups';
  if (names !== 'rows') return null;
  const fields = manifest.inputs.rows.items?.properties || {};
  if (fields.days && fields.event && fields.x) return 'survivalRows';
  return fields.x && fields.y ? 'binaryRows' : null;
}

// Who can be analysed: followed up, at risk, outcome measurable, exposure known.
const analysable = (followed) => followed
  .filter((r) => r.outcome.atRisk && r.outcome.measurable && r.exposed !== null);

module.exports = { FEEDS, feedFor, analysable };
