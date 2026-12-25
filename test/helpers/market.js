// A small Marketplace on disk. files: { 'fhir/x.json': [role, body] }
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');

function market(t, files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vrr-market-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const lists = { fhir: [], emr: [] };
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  for (const [rel, [role, body]] of Object.entries(files)) {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    write(rel, text);
    const list = rel.split('/')[0];
    lists[list].push({ path: rel, ...(list === 'fhir' && { role }), bytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex') });
  }
  write('fhir/manifest.json', JSON.stringify({ format: 'vibe-market-fhir/1', files: lists.fhir }));
  write('emr/manifest.json', JSON.stringify({ format: 'vcei-emr-manifest/1', files: lists.emr }));
  return { dir, write };
}

module.exports = { market };
