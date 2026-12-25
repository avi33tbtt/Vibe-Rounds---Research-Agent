// Reads forms, rules and definitions from the Marketplace into layer 3, verified by checksum.
const path = require('node:path').posix;
const { registerItems } = require('../../packages/core/context/forms');
const { reader, listFiles, readVerified } = require('./read');

const KINDS = { form: 'form', 'form-rules': 'rules', 'disease-rules': 'rules', 'disease-module': 'definition' };
const SAFE_PATH = /^fhir\/(forms|cohort)\/[A-Za-z0-9_./-]+\.json$/;

async function readItems(source) {
  const read = reader(source);
  const files = await listFiles(read);
  const packages = {};
  for (const f of files.filter((x) => x.role === 'form-package')) {
    if (!SAFE_PATH.test(f.path) || f.path.includes('..')) throw new Error(`unsafe path: ${f.path}`);
    packages[path.dirname(f.path)] = JSON.parse(await readVerified(read, f));
  }
  const items = [];
  for (const f of files.filter((x) => Object.hasOwn(KINDS, x.role))) {
    if (!SAFE_PATH.test(f.path) || f.path.includes('..')) throw new Error(`unsafe path: ${f.path}`);
    const body = JSON.parse(await readVerified(read, f));
    const pkg = packages[path.dirname(f.path)];
    const itemId = body.id || body.key;
    if (typeof itemId !== 'string') throw new Error(`${f.path}: no id`);
    items.push({
      itemId, kind: KINDS[f.role], path: f.path, sha256: f.sha256, body,
      // A file with no version of its own takes its package's; failing that, its checksum.
      version: String(body.version || pkg?.version || f.sha256.slice(0, 12)),
      title: body.title || itemId,
      status: body.status || pkg?.status || 'unknown',
    });
  }
  return items;
}

const syncForms = async (pool, source) => registerItems(pool, await readItems(source));

module.exports = { syncForms, readItems };
