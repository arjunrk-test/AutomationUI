// The demo application the example tests run against: two pages and a small users API.
// Playwright starts it by itself while BASE_URL or API_BASE_URL points at it
// (see webServer in playwright.config.js). To look at it yourself: npm run sample-app
//
// Data is kept in memory and the logins are public, so never use this for anything real.
// Delete this folder once your own application is set up (see FRAMEWORK-GUIDE.md).

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 4599;
const PAGES = { '/': 'login.html', '/login': 'login.html', '/dashboard': 'dashboard.html' };
const ACCOUNTS = { 'demo.user@example.com': 'demo-password', 'demo.admin@example.com': 'demo-password' };
const TOKEN = 'demo-token';
const FIELDS = ['name', 'email', 'role', 'status', 'startDate', 'document'];

let nextId = 3;
const users = new Map([
  [1, { id: 1, name: 'Dana Example', email: 'dana@example.com', role: 'admin', status: 'active' }],
  [2, { id: 2, name: 'Sam Example', email: 'sam@example.com', role: 'tester', status: 'active' }],
]);

function send(res, status, body, headers = {}) {
  const json = body !== undefined;
  res.writeHead(status, { ...(json ? { 'Content-Type': 'application/json; charset=utf-8' } : {}), ...headers });
  res.end(json ? JSON.stringify(body) : undefined);
}

async function readJson(req) {
  let text = '';
  for await (const chunk of req) text += chunk;
  const body = JSON.parse(text || '{}');
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new SyntaxError('Expected an object');
  return body;
}

/** Returns the problems with a user's data; "partial" checks only the fields that were sent. */
function problems(data, partial, id) {
  const found = ['name', 'email'].filter((f) => (partial ? f in data : true) && !data[f]).map((f) => `${f} is required`);
  const duplicate = data.email && [...users.values()].some((u) => u.email === data.email && u.id !== id);
  return { found, duplicate };
}

const pickFields = (data) => Object.fromEntries(FIELDS.filter((f) => f in data).map((f) => [f, data[f]]));

async function api(req, res, url) {
  if (url.pathname === '/api/auth/login' && req.method === 'POST') {
    const { username, password } = await readJson(req);
    const ok = Object.hasOwn(ACCOUNTS, username) && ACCOUNTS[username] === password;
    return ok ? send(res, 200, { token: TOKEN }) : send(res, 401, { error: 'Invalid email or password' });
  }

  const match = url.pathname.match(/^\/api\/users(?:\/(\d+))?$/);
  if (!match) return send(res, 404, { error: 'Not found' });
  const id = match[1] ? Number(match[1]) : undefined;
  const allow = id ? 'GET, HEAD, PUT, PATCH, DELETE, OPTIONS' : 'GET, POST, HEAD, OPTIONS';
  if (req.method === 'OPTIONS') return send(res, 204, undefined, { Allow: allow });
  if (!allow.split(', ').includes(req.method)) return send(res, 405, { error: 'Method not allowed' }, { Allow: allow });
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(res, 401, { error: 'Unauthorized' });

  if (id === undefined) {
    if (req.method === 'POST') {
      const data = await readJson(req);
      const { found, duplicate } = problems(data, false);
      if (found.length) return send(res, 400, { error: 'Validation failed', details: found });
      if (duplicate) return send(res, 409, { error: 'Email already exists' });
      const user = { id: nextId++, role: 'tester', status: 'active', ...pickFields(data) };
      users.set(user.id, user);
      return send(res, 201, user);
    }
    const role = url.searchParams.get('role');
    const search = (url.searchParams.get('search') ?? '').toLowerCase();
    const data = [...users.values()].filter((u) => (!role || u.role === role) && `${u.name} ${u.email}`.toLowerCase().includes(search));
    return send(res, 200, { total: data.length, data });
  }

  const user = users.get(id);
  if (!user) return send(res, 404, { error: 'User not found' });
  if (req.method === 'DELETE') {
    users.delete(id);
    return send(res, 204);
  }
  if (req.method === 'PUT' || req.method === 'PATCH') {
    const data = await readJson(req);
    const partial = req.method === 'PATCH';
    const { found, duplicate } = problems(data, partial, id);
    if (found.length) return send(res, 400, { error: 'Validation failed', details: found });
    if (duplicate) return send(res, 409, { error: 'Email already exists' });
    const saved = { ...(partial ? user : { id, role: 'tester', status: 'active' }), ...pickFields(data) };
    users.set(id, saved);
    return send(res, 200, saved);
  }
  return send(res, 200, user); // GET, and HEAD (Node leaves the body out)
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (!Object.hasOwn(PAGES, url.pathname)) return send(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(path.join(__dirname, PAGES[url.pathname])));
  } catch (error) {
    send(res, error instanceof SyntaxError ? 400 : 500, { error: error instanceof SyntaxError ? 'Invalid JSON' : 'Server error' });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Demo app: http://127.0.0.1:${PORT}`));
