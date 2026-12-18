// Serves games/ on http://127.0.0.1:8767 and lets the games save their
// action logs into playthroughs/ automatically.
//   node serve.mjs [port]      (or: npm run serve)
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./games/', import.meta.url));
const logs = fileURLToPath(new URL('./playthroughs/', import.meta.url));
const port = +(process.argv[2] ?? 8767);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.md': 'text/markdown; charset=utf-8', '.svg': 'image/svg+xml' };

createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url === '/__save-log') {
      let body = '';
      for await (const chunk of req) { body += chunk; if (body.length > 5e6) throw new Error('too large'); }
      const { name, markdown } = JSON.parse(body);
      if (!/^[a-z0-9-]+-log-[0-9TZ-]+\.md$/i.test(name) || typeof markdown !== 'string') { res.writeHead(400).end('bad name'); return; }
      await mkdir(logs, { recursive: true });
      await writeFile(join(logs, name), markdown);
      res.writeHead(204).end();
      return;
    }
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
    const file = join(root, path || 'index.html');
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 500).end(String(error.message));
  }
}).listen(port, '127.0.0.1', () => console.log(`Serving ${root} at http://127.0.0.1:${port}/ (logs auto-save to ${logs})`));
