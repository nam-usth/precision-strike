// Saves frames a test page POSTs (a PNG/JPEG data URL as the body) to <outDir>/<name>.<ext>.
// Ported from Defense of the Dominion's notes/test-scripts/recv.mjs.
// Usage: node tools/harness/recv.mjs [port=8766] [outDir=tools/harness/shots]
//   page: fetch('http://127.0.0.1:8766/?name=base_f010', {method:'POST', body: canvas.toDataURL('image/png')})
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.argv[2] || 8766);
const DIR = path.resolve(process.argv[3] || path.join(HERE, 'shots'));
fs.mkdirSync(DIR, { recursive: true });
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const q = new URL(req.url, 'http://x').searchParams;
  const name = (q.get('name') || 'shot').replace(/[^\w.\-\/]/g, '_').replace(/\.\.+/g, '_');
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString();
    const ext = body.startsWith('data:image/jpeg') ? '.jpg' : body.startsWith('data:image/png') ? '.png' : '.txt';
    const file = path.join(DIR, name + ext);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, ext === '.txt' ? body : Buffer.from(body.slice(body.indexOf(',') + 1), 'base64'));
    res.writeHead(200); res.end('saved ' + file);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`recv: saving to ${DIR} on :${PORT}`));
