// Servidor local de teste: serve o build (dist) + /api/game com banco em memória.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { handle } from '../api/_lib/logic.js';
import { memoryStore } from './memory-store.js';

const store = memoryStore();
const dist = path.resolve('dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  if (req.url.startsWith('/api/game')) {
    let body = ''; for await (const c of req) body += c;
    const { status, data } = await handle(store, JSON.parse(body || '{}'));
    res.writeHead(status, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(data));
  }
  let f = path.join(dist, req.url.split('?')[0]);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(4173, () => console.log('http://localhost:4173'));
