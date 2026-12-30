// Run on your own computer: npm run dev
// With GEMINI_KEY set it uses real AI. Without it, simple keyword rules stand in (the page says so).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../lib/api.mjs';
import { geminiReader } from '../lib/understand.mjs';
import { keywordReader } from '../lib/keywords.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const mem = new Map(); let n = 0;
const store = {
  async load(id) { const r = mem.get(id); return r ? { data: JSON.parse(r.data), etag: r.etag } : null; },
  async create(id, data) { mem.set(id, { data: JSON.stringify(data), etag: String(++n) }); },
  async save(id, data, etag) { if (mem.get(id)?.etag !== etag) return false; mem.set(id, { data: JSON.stringify(data), etag: String(++n) }); return true; },
  async remove(id) { mem.delete(id); },
};
const key = process.env.GEMINI_KEY;
const port = Number(process.env.PORT) || 8888;
http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname.startsWith('/api/')) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await handle(new Request(url, { method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }),
      { store, reader: key ? geminiReader({ key }) : keywordReader, mode: key ? 'ai' : 'keywords' });
    res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(await r.text());
  }
  let file = path.normalize(path.join(root, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!path.extname(file)) file += '.html';
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(file); res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, () => console.log(`Open http://localhost:${port}  (${key ? 'real AI' : 'keyword mode, no AI key'})`));
