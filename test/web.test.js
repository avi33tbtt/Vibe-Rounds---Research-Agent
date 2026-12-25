const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadWeb } = require('./helpers/web');

const web = path.join(__dirname, '../apps/web');

test('the screens build', async (t) => {
  const { build } = await import('vite');
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrr-web-'));
  t.after(() => fs.rmSync(outDir, { recursive: true, force: true }));
  await build({ root: web, configFile: false, logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  assert.ok(fs.existsSync(path.join(outDir, 'index.html')));
});

test('light and dark define the same colours, and there is a phone layout', () => {
  const css = fs.readFileSync(path.join(web, 'src/theme.css'), 'utf8');
  const names = (selector) => [...css.split(`${selector} {`)[1].split('}')[0].matchAll(/(--[\w-]+):/g)]
    .map((m) => m[1]).filter((n) => !n.startsWith('--r-')).sort();
  assert.deepStrictEqual(names(':root[data-theme="dark"]'), names(':root'));
  assert.match(css, /@media \(max-width: 600px\)/);
});

test('shared states: loading, empty, error, and the stored theme wins', async (t) => {
  const { load, html } = await loadWeb(t);
  const { View } = await load('ui.jsx');
  const view = (state) => html(View, { load: state, empty: 'nothing yet', children: () => 'content' });
  assert.match(view({}), /Loading/);
  assert.match(view({ data: [] }), /nothing yet/);
  assert.match(view({ error: 'broke', reload() {} }), /broke.*Try again/);
  assert.strictEqual(view({ data: [1] }), 'content');
  const { initialTheme } = await load('theme.js');
  assert.strictEqual(initialTheme('light', true), 'light');
  assert.strictEqual(initialTheme(null, true), 'dark');
});
