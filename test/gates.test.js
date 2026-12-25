const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const registry = require('../packages/core/capability/registry');
const { runStaticGates } = require('../packages/core/capability/gates');
const { freshDb } = require('./helpers/db');
const { demoPackage } = require('./helpers/capability');

test('one changed byte is refused', async (t) => {
  const pool = await freshDb(t);
  const { root, manifest } = demoPackage(t);
  const { id } = await registry.index(pool, manifest);
  assert.deepStrictEqual((await runStaticGates(pool, id, { root })).map((g) => g.passed), [true, true]);
  const file = path.join(root, manifest.binding.entry);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('n * 2', 'n * 3'));
  const [integrity] = await runStaticGates(pool, id, { root });
  assert.deepStrictEqual(integrity.errors, ['checksum does not match']);
});

test('incompatible manifests and symlinks are refused', async (t) => {
  const pool = await freshDb(t);
  const { root, manifest } = demoPackage(t);
  const bad = { ...manifest, inputs: { n: 'a number' }, dependencies: ['x'] };
  const { id } = await registry.index(pool, bad);
  assert.strictEqual((await runStaticGates(pool, id, { root }))[1].passed, false);
  const file = path.join(root, manifest.binding.entry);
  fs.renameSync(file, `${file}.real`);
  fs.symlinkSync(`${file}.real`, file);
  assert.match((await runStaticGates(pool, id, { root }))[0].errors.join(), /not a plain file/);
});
