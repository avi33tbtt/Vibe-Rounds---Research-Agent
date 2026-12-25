// Loads the screens' JSX for server-side render checks.
const path = require('node:path');

async function loadWeb(t) {
  const { createServer } = await import('vite');
  const server = await createServer({ root: path.join(__dirname, '../../apps/web'), configFile: false,
    logLevel: 'silent', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
  t.after(() => server.close());
  // The same React instance the loaded screens import.
  const react = require('react');
  const dom = require('react-dom/server');
  return {
    load: (file) => server.ssrLoadModule(`/src/${file}`),
    html: (Component, props) => dom.renderToStaticMarkup(react.createElement(Component, props)),
  };
}

module.exports = { loadWeb };
