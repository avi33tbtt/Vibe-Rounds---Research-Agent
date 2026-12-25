const { createHash } = require('node:crypto');

// JSON with sorted keys, so key order never changes a hash.
const canonical = (v) => {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  }
  return String(JSON.stringify(v));
};
const sha256 = (v) => createHash('sha256').update(canonical(v)).digest('hex');

module.exports = { canonical, sha256 };
