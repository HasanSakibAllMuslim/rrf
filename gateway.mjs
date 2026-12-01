import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(ROOT, '.env') });
const PORT = Number(process.env.PORT || 3000);
const children = [];

function launch(name, folder, port) {
  const cwd = path.join(ROOT, folder);
  const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd,
    env: { ...process.env, NODE_ENV: 'production', PORT: String(port) },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  child.on('exit', (code) => {
    console.error(`[${name}] exited with code ${code}`);
    if (!shuttingDown) process.exitCode = 1;
  });
  children.push(child);
}

let shuttingDown = false;
launch('name-finder', 'name-finder-backend', 3101);
launch('private-dashboard', 'private-dashboard-backend', 3102);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
};

function proxy(req, res, upstreamPort, prefix) {
  const pathname = req.url.startsWith(prefix) ? req.url.slice(prefix.length) || '/' : req.url;
  const headers = { ...req.headers, host: req.headers.host };
  headers['x-forwarded-host'] = req.headers['x-forwarded-host'] || req.headers.host;
  headers['x-forwarded-proto'] = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
  headers['x-forwarded-for'] = [req.headers['x-forwarded-for'], req.socket.remoteAddress].filter(Boolean).join(', ');
  const upstream = http.request({
    hostname: '127.0.0.1', port: upstreamPort, method: req.method,
    path: pathname, headers,
  }, (upstreamRes) => {
    res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
    upstreamRes.pipe(res);
  });
  upstream.on('error', (error) => {
    console.error('Backend proxy error:', error.message);
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'Backend service is starting or unavailable.' }));
  });
  req.pipe(upstream);
}

const server = http.createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }
  if (req.url.startsWith('/api/namefinder/')) {
    proxy(req, res, 3101, '/api/namefinder');
    return;
  }
  if (req.url.startsWith('/api/dashboard/')) {
    proxy(req, res, 3102, '/api/dashboard');
    return;
  }

  const dist = path.join(ROOT, 'dist');
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const requested = urlPath === '/' ? path.join(dist, 'index.html') : path.resolve(dist, `.${urlPath}`);
  if (!requested.startsWith(dist + path.sep) && requested !== path.join(dist, 'index.html')) {
    res.writeHead(400); res.end('Bad request'); return;
  }
  const file = fs.existsSync(requested) && fs.statSync(requested).isFile()
    ? requested : path.join(dist, 'index.html');
  if (!fs.existsSync(file)) {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Build output not found. Run npm run build first.');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Retina Unified Workspace listening on port ${PORT}`);
});

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

