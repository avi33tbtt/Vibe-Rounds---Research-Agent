const test = require('node:test');
const assert = require('node:assert');
const { sandboxRunner } = require('../packages/core/runtime/sandbox');

const run = (code, limits) => sandboxRunner(
  { manifest: { binding: { entry: 'a/index.js' } }, sources: { 'a/index.js': code } }, { n: 2 }, limits);

test('runs a package and its own files only', async () => {
  assert.deepStrictEqual(await run('module.exports = ({ n }) => ({ n: n + 1 });'), { n: 3 });
  await assert.rejects(run("module.exports = () => require('node:net');"), /module not allowed/);
  await assert.rejects(run("module.exports = () => require('./other');"), /module not allowed/);
});

test('no process, network or generated code', async () => {
  const out = await run('module.exports = () => ({ a: typeof process, b: typeof fetch, c: typeof setTimeout });');
  assert.deepStrictEqual(out, { a: 'undefined', b: 'undefined', c: 'undefined' });
  await assert.rejects(run("module.exports = () => this.constructor.constructor('return process')();"), /./);
  await assert.rejects(run("module.exports = () => Function('return 1')();"), /Code generation/);
  await assert.rejects(run("module.exports = () => import('node:fs');"), /import is not allowed/);
});

test('time and memory limits', async () => {
  await assert.rejects(run('module.exports = () => { for (;;) {} };', { timeoutMs: 1500 }), /time/i);
  await assert.rejects(run('module.exports = () => { const a = []; for (;;) a.push(new Array(1e5).fill(1.5)); };',
    { memoryMb: 64 }), /memory/);
  await assert.rejects(run('module.exports = () => { const a = []; for (;;) a.push(new Uint8Array(1e7).fill(1)); };',
    { memoryMb: 64 }), /memory/);
});
