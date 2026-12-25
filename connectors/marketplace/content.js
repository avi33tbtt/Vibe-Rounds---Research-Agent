// Reads every file on both Marketplace lists, verified by size and checksum, into the content index.
// A checksum that does not match means nothing from that read is used.
const posix = require('node:path').posix;
const { describeItem, indexItems } = require('../../packages/core/context/content');
const { reader, listFiles, readVerified } = require('./read');

const safe = (list, p) => typeof p === 'string' && p.startsWith(`${list}/`) && posix.normalize(p) === p
  && /^[A-Za-z0-9_./-]+$/.test(p);

async function listEmr(read) {
  const list = JSON.parse(await read('emr/manifest.json'));
  if (list.format !== 'vcei-emr-manifest/1' || !Array.isArray(list.files)) throw new Error('unknown Marketplace EMR format');
  return list.files.map((f) => ({ ...f, role: 'emr-form' }));
}

async function readContent(source) {
  const read = reader(source);
  const files = [];
  for (const [list, entries] of [['fhir', await listFiles(read)], ['emr', await listEmr(read)]]) {
    for (const f of entries) {
      if (!safe(list, f.path)) throw new Error(`unsafe path: ${f.path}`);
      files.push({ list, path: f.path, role: String(f.role), sha256: f.sha256, bytes: await readVerified(read, f) });
    }
  }
  const packages = new Map(files.filter((f) => f.role === 'form-package')
    .map((f) => [posix.dirname(f.path), describeItem(f).body]));
  return files.map((f) => describeItem(f, packages.get(posix.dirname(f.path))));
}

const syncContent = async (pool, source) => indexItems(pool, await readContent(source));

module.exports = { syncContent, readContent };
