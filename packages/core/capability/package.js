// Reads a package's listed files once, so what is hashed is exactly what runs.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

function readPackage(root, manifest) {
  const files = manifest.binding.files || [];
  if (!files.length) throw new Error('package lists no files');
  const base = fs.realpathSync(root);
  const hash = createHash('sha256');
  const sources = {};
  for (const file of [...files].sort()) {
    const full = path.join(base, file);
    if (path.isAbsolute(file) || path.posix.normalize(file) !== file || file.startsWith('..')) {
      throw new Error(`bad file path: ${file}`);
    }
    if (fs.realpathSync(full) !== full || !fs.statSync(full).isFile()) throw new Error(`not a plain file: ${file}`);
    const bytes = fs.readFileSync(full);
    hash.update(`${file}\0${bytes.length}\0`).update(bytes);
    sources[file] = bytes.toString('utf8');
  }
  return { sha256: hash.digest('hex'), sources };
}

module.exports = { readPackage };
