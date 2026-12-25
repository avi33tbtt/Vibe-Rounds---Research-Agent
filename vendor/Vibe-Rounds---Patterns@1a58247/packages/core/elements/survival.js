// Kaplan-Meier from the first record of one element to the first record of another (ND-38). Censored at the
// last day-dated record of the same time kind (ND-5), 95% log-log interval. Order is not cause (ND-1); a
// patient whose days cannot be compared is left out and counted, never read as zero (ND-17).
const DAY = 86400000;
const LEAST = 20; // Demo value (ND-6).
const SMALL = 5;

const keyOf = ({ system, code }) => `${system}|${code}`;
const isDay = (t) => !!t && t.length >= 10;
const days = (from, to) => (Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / DAY;
const none = (n) => n === 0 || n >= SMALL;

const startSurvival = () => ({ kinds: {} });

// byPatient: Map(patient -> one row per element and time kind of { system, code, timeKind, start, last }).
function addSurvival(state, byPatient, from, to) {
  for (const rows of byPatient.values()) {
    const outcomes = rows.filter((r) => keyOf(r) === keyOf(to));
    for (const mine of rows.filter((r) => keyOf(r) === keyOf(from))) {
      const kind = state.kinds[mine.timeKind] ??= { times: [], already: 0, unknown: 0 };
      const other = outcomes.find((r) => r.timeKind === mine.timeKind);
      // An outcome recorded only under another time kind cannot be placed, so it is not "no outcome".
      if (!isDay(mine.start) || (other ? !isDay(other.start) : outcomes.length)) kind.unknown += 1;
      else if (other && days(mine.start, other.start) <= 0) kind.already += 1;
      else if (other) kind.times.push([days(mine.start, other.start), 1]);
      else {
        const last = rows.filter((r) => r.timeKind === mine.timeKind && r.last).map((r) => r.last).sort().at(-1);
        kind.times.push([Math.max(0, days(mine.start, last)), 0]);
      }
    }
  }
  return state;
}

// A point is given only when 5 or more outcomes have added up since the last one, and the numbers censored
// and still followed are each 0 or at least 5, so no small group can be read off or worked out (ND-2).
// open gives a point on every day with an outcome, for the owner's own screen only (ND-57).
function curve(times, open) {
  const byDay = Map.groupBy(times.toSorted(([a], [b]) => a - b), ([day]) => day);
  const points = [];
  let atRisk = times.length;
  let survival = 1;
  let sum = 0; // Greenwood
  let events = 0;
  let censored = 0;
  for (const [day, here] of byDay) {
    const d = here.filter(([, event]) => event).length;
    if (d) {
      survival *= 1 - d / atRisk;
      sum += d / (atRisk * (atRisk - d));
    }
    atRisk -= here.length;
    events += d;
    censored += here.length - d;
    if (open ? !events : events < SMALL || !none(censored) || !none(atRisk)) continue;
    const spread = survival > 0 ? Math.exp((1.96 * Math.sqrt(sum)) / Math.abs(Math.log(survival))) : null;
    points.push({
      day, survival, events, censored, atRisk,
      low: spread && survival ** spread, high: spread && survival ** (1 / spread),
    });
    events = 0;
    censored = 0;
  }
  return points;
}

// The least number followed stays when open: it is about a usable curve, not about hiding.
const finishSurvival = (state, open) => ({
  ...(open && { open: true }),
  curves: Object.entries(state.kinds).sort(([a], [b]) => a.localeCompare(b)).map(([timeKind, k]) => {
    const excluded = open || (none(k.already) && none(k.unknown)) ? { already: k.already, unknown: k.unknown } : null;
    return k.times.length < LEAST ? { timeKind, patients: null, excluded: null, points: [] }
      : { timeKind, patients: k.times.length, excluded, points: curve(k.times, open) };
  }),
});

module.exports = { startSurvival, addSurvival, finishSurvival, curve };
