// Runs inside its own process. Package code gets a bare VM context: no process, no network, no Node modules,
// only the files listed in its manifest. Nothing from this realm is handed to it.
const vm = require('node:vm');

const BOOT = `(() => {
  const defs = Object.create(null), cache = Object.create(null);
  const resolve = (from, req) => {
    if (!req.startsWith('.')) throw new Error('module not allowed: ' + req);
    const parts = from.split('/').slice(0, -1);
    for (const p of req.split('/')) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); }
    const path = parts.join('/');
    return defs[path] ? path : path + '.js';
  };
  const load = (path) => {
    if (!defs[path]) throw new Error('module not allowed: ' + path);
    if (!cache[path]) {
      const module = { exports: {} };
      cache[path] = module;
      defs[path](module, module.exports, (req) => load(resolve(path, req)));
    }
    return cache[path].exports;
  };
  return { defs, load };
})()`;

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  let reply;
  try {
    const { entry, sources, inputs, timeoutMs } = JSON.parse(input);
    const context = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
    const boot = vm.runInContext(BOOT, context);
    for (const [file, code] of Object.entries(sources)) {
      if (!file.endsWith('.js')) continue;
      // import() would hand the code an object from outside the context.
      if (/\bimport\b/.test(code)) throw new Error(`import is not allowed: ${file}`);
      boot.defs[file] = vm.runInContext(`(function (module, exports, require) {${code}\n})`, context, { filename: file });
    }
    context.LOAD = boot.load;
    context.ENTRY = entry;
    context.INPUTS = JSON.stringify(inputs);
    const out = vm.runInContext('JSON.stringify(LOAD(ENTRY)(JSON.parse(INPUTS)))', context, { timeout: timeoutMs });
    if (out === undefined) throw new Error('the package returned nothing');
    reply = `{"ok":true,"outputs":${out}}`;
  } catch (err) {
    reply = JSON.stringify({ ok: false, error: String(err?.message).slice(0, 500) });
  }
  process.stdout.write(reply);
});
