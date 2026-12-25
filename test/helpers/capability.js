// A tiny throwaway package: doubles a number.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readPackage } = require('../../packages/core/capability/package');

const CODE = 'module.exports = ({ n }) => ({ double: n * 2 });\n';

function demoPackage(t, { code = CODE, fixtures = [{ inputs: { n: 2 }, expected: { double: 4 } }] } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vrr-pkg-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'capabilities/demo'), { recursive: true });
  fs.writeFileSync(path.join(root, 'capabilities/demo/index.js'), code);
  fs.writeFileSync(path.join(root, 'capabilities/demo/fixtures.json'), JSON.stringify(fixtures));
  const manifest = {
    format: 'vrr-capability/1', capability_id: 'demo_double', name: 'Demo double', category: 'demo',
    source: { app: 'test', repo: '', commit: '0'.repeat(40) }, version: '1.0.0', integration: 'package',
    binding: { connector: 'package', operation: 'run', entry: 'capabilities/demo/index.js',
      files: ['capabilities/demo/index.js', 'capabilities/demo/fixtures.json'] },
    inputs: { n: { type: 'number' } }, outputs: { double: { type: 'number' } },
    requires: { data: [], content: [], runtime: 'node>=22' }, dependencies: [], integrity: { sha256: '' },
    permissions: { data: 'none', network: [], patient_level_output: false }, execution_mode: 'deterministic',
  };
  manifest.integrity.sha256 = readPackage(root, manifest).sha256;
  return { root, manifest };
}

module.exports = { demoPackage };
