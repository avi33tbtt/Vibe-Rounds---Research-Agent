// Dependency-free lint: every .js file must parse, with no tabs or trailing spaces.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SKIP = new Set(['node_modules', '.git', 'vendor', 'dist']);
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (SKIP.has(e.name)) return [];
  const full = path.join(dir, e.name);
  return e.isDirectory() ? walk(full) : full.endsWith('.js') ? [full] : [];
});

let failed = 0;
for (const file of walk(path.join(__dirname, '..'))) {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stderr); failed++; }
  if (/\t|[ ]+$/m.test(fs.readFileSync(file, 'utf8'))) { console.error(`${file}: tab or trailing space`); failed++; }
}
process.exit(failed ? 1 : 0);
