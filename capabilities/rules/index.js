// Runs the threshold rules of a FHIR PlanDefinition against one record's observations.
// Only one expression shape is understood; anything else is reported, never guessed or evaluated.
const EXPRESSION = /^%resource\.value\.ofType\(Quantity\)\.value (<|<=|>|>=) (-?\d+(?:\.\d+)?)$/;
const OPS = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b };
const UNITS = 'http://hl7.org/fhir/StructureDefinition/elementdefinition-allowedUnits';

function evaluate(action, observations) {
  const out = (status, extra = {}) => ({ rule: String(action.id), status, ...extra });
  const conditions = action.condition || [];
  const inputs = action.input || [];
  if (conditions.length !== 1 || inputs.length !== 1) return out('not_evaluated', { reason: 'needs one condition and one input' });
  const match = EXPRESSION.exec(conditions[0].expression?.expression || '');
  if (!match) return out('not_evaluated', { reason: 'unsupported expression' });
  const codes = (inputs[0].codeFilter || []).flatMap((f) => (f.path === 'code' ? f.code || [] : []));
  const units = (inputs[0].extension || []).filter((e) => e.url === UNITS)
    .flatMap((e) => e.valueCodeableConcept?.coding || []).map((c) => c.code);
  if (!codes.length || !units.length) return out('not_evaluated', { reason: 'no code or unit stated' });

  const found = observations.filter((o) => codes.some((c) => c.system === o.system && c.code === o.code));
  if (!found.length) return out('no_record');
  const date = found.map((o) => o.date).sort().pop();
  const latest = found.filter((o) => o.date === date);
  if (latest.some((o) => !units.includes(o.unit))) return out('not_evaluated', { reason: 'unit not allowed', date });
  const limit = Number(match[2]);
  return out(latest.some((o) => OPS[match[1]](o.value, limit)) ? 'met' : 'not_met', { date });
}

module.exports = ({ rules, observations }) => ({
  ruleSet: String(rules.id),
  reviewStatus: String(rules.status || 'unknown'),
  results: (rules.action || []).map((a) => evaluate(a, observations)),
});
