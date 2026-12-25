// A stand-in app on this machine. routes: { 'METHOD /path': (body, req) => [status, json] }
const http = require('node:http');

async function fakeApp(t, routes, { password = 'service-password-1' } = {}) {
  const calls = [];
  let session = 0;
  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (c) => { text += c; });
    req.on('end', async () => {
      const body = text ? JSON.parse(text) : undefined;
      const url = new URL(req.url, 'http://x');
      const reply = (status, json, headers = {}) => {
        res.writeHead(status, { 'content-type': 'application/json', ...headers });
        res.end(JSON.stringify(json));
      };
      if (url.pathname === '/api/auth/login' || url.pathname === '/api/sign-in') {
        if (body.password !== password) return reply(401, { error: 'wrong' });
        return reply(200, { ok: true }, { 'set-cookie': `s=${++session}; HttpOnly` });
      }
      if (req.headers.cookie !== `s=${session}`) return reply(401, { error: 'sign in' });
      calls.push({ method: req.method, path: url.pathname, body, headers: req.headers });
      const route = routes[`${req.method} ${url.pathname}`];
      if (!route) return reply(404, { error: 'no such route' });
      const out = await route(body, req);
      if (out) reply(...out);
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const options = { baseUrl: `http://127.0.0.1:${server.address().port}`, username: 'svc@example.org', password };
  return { options, calls, endSessions: () => { session += 100; } };
}

module.exports = { fakeApp };
