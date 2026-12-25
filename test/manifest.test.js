const test = require('node:test');
const assert = require('node:assert');
const { validateManifest } = require('../packages/core/capability/manifest');
const { checkSchema, validate } = require('../packages/core/capability/schema');
const example = require('./fixtures/manifest-example.json');

test('the PLAN §5.2 example validates', () => assert.deepStrictEqual(validateManifest(example), []));

test('broken manifests fail', () => {
  const broken = [
    { format: 'vrr-capability/2' }, { capability_id: 'Bad Id' }, { version: '1' }, { integration: 'script' },
    { execution_mode: 'model' }, { extra: 1 }, { inputs: [] }, { permissions: { data: 'write' } },
  ];
  for (const change of broken) assert.ok(validateManifest({ ...example, ...change }).length, JSON.stringify(change));
  const missing = { ...example };
  delete missing.integrity;
  assert.ok(validateManifest(missing).length);
});

test('unknown schema keywords are refused', () => {
  assert.ok(checkSchema({ type: 'string', format: 'email' }).length);
  assert.ok(validate({ type: 'number' }, NaN).length);
});
