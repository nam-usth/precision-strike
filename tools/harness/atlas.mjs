// Headless dump of the strike-VFX atlas and ramps (js/vfx/textures.js) to PNG, modelled on capture.mjs.
// Owner: TEXTURES. Drives tools/atlas-view.html in headless Chrome/Edge over the DevTools protocol (Node's
// built-in WebSocket and a static server on a free port, so several agents can run it at once).
//
// Usage:
//   node tools/harness/atlas.mjs --out <dir> [--prefix atlas] [--tex live|stub] [--sprites live|stub]
//        [--what atlas,lit,ramps,stats,mock,compare]   (default: all of them)
//        [--times 0,120,240,...]   mock-column frames / comparison times, ms after impact
//        [--anchor 1..5]           GIF strike for the comparison (1 = S1 at f16, 4 = S4 at f67)
//        [--eval "<expr>"]          evaluate an expression in the page (window.AV) and print its JSON result
// Writes, under <out>:
//   <p>_atlas_rgba.png, <p>_atlas_r.png, <p>_atlas_g.png      the whole atlas at half size (up is up)
//   <p>_lit_<set>_<phase>.png                                 cells shaded through their ramp as the sprite shader
//                                                             does (T, heatK of the phase) over a sand background
//   <p>_ramps.png                                             the 8 ramp rows (display colour; brightness line)
//   <p>_stats.json                                            bake ms, pixel hash, a second bake's hash (determinism),
//                                                             flipbook silhouette IoU vs frame 0, lumps across
//   <p>_mock_t<ms>.png                                        a mock column (review only) at 1050 x 658, SC2 camera
//   <p>_compare_s<anchor>.png                                 GIF crops over mock-column crops
// Exit code 0 only if the page logged no errors.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg('out', path.join(ROOT, 'tools/harness/shots')));
const PREFIX = arg('prefix', 'atlas');
const TEX = arg('tex', 'live');
const SPR = arg('sprites', 'live');
if (!['live', 'stub'].includes(TEX) || !['live', 'stub'].includes(SPR)) { console.error(`--tex and --sprites take live or stub (got ${TEX}, ${SPR})`); process.exit(2); }
const WHAT = new Set(arg('what', 'atlas,lit,ramps,stats,mock,compare').split(',').map(s => s.trim()));
const TIMES = arg('times', '0,120,240,400,560,720,880,1040,1200').split(',').map(Number);
const ANCHOR = Math.min(5, Math.max(1, Number(arg('anchor', 1)) | 0));
const EVAL = arg('eval', '');   // an expression evaluated in the page (window.AV is the API); its JSON result is printed
fs.mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------------ static server
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/favicon.ico') { res.writeHead(204).end(); return; }
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  let body;
  try { body = await readFile(file); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

// ------------------------------------------------------------------ browser
const CANDIDATES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const exe = process.env.HARNESS_BROWSER || CANDIDATES.find(f => fs.existsSync(f));
if (!exe) { console.error('no Chrome/Edge found; set HARNESS_BROWSER'); process.exit(2); }
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ps-atlas-'));
const chrome = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1400,900',
  '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--no-first-run', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
// The browser profile (10-20 MB) is removed after the browser has exited. A timer in an 'exit' handler never
// fires, so the old cleanup leaked one profile per run into %TEMP% (C: filled up); quit() waits for the exit.
let cleaned = false;
const chromeGone = new Promise(r => chrome.once('exit', r));
const rmProfile = () => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {} };
const cleanup = () => {
  if (cleaned) return; cleaned = true;
  try { chrome.kill(); } catch {}
  server.close();
};
process.on('exit', () => { cleanup(); rmProfile(); });
const quit = async (code) => {
  try {   // the browser closes itself: killing the started process alone can leave it running (capture.mjs shutdown)
    const v = await (await fetch(`http://127.0.0.1:${devPort}/json/version`)).json(), b = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise((r, j) => { b.onopen = r; b.onerror = j; });
    b.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
    await new Promise(r => { b.onclose = r; setTimeout(r, 4000); });
  } catch { /* it never started, or is gone already */ }
  cleanup();
  await Promise.race([chromeGone, new Promise(r => setTimeout(r, 3000))]);
  rmProfile();
  process.exit(code);
};
const portFile = path.join(profile, 'DevToolsActivePort');
let devPort = 0;
for (let i = 0; i < 200 && !devPort; i++) {
  await new Promise(r => setTimeout(r, 100));
  try { if (fs.existsSync(portFile)) devPort = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]) || 0; } catch { devPort = 0; }
}
if (!devPort) { console.error('browser did not start'); await quit(2); }
const target = await (await fetch(`http://127.0.0.1:${devPort}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const pending = new Map(); const errors = []; const warnings = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'warning') warnings.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));
};
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/tools/atlas-view.html?tex=${TEX}&sprites=${SPR}` });

const t0 = Date.now();
let ready = false, pageErr = null;
while (!ready && Date.now() - t0 < 60000) {
  await new Promise(r => setTimeout(r, 200));
  try { ready = await evaluate('!!window.__avReady'); pageErr = await evaluate('window.__avError || null'); } catch {}
  if (pageErr) break;
}
const fail = async (msg) => { console.error(msg); if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n')); await quit(1); };
if (!ready) await fail('atlas-view did not get ready: ' + (pageErr || 'timeout'));

const save = (name, url) => { fs.writeFileSync(path.join(OUT, name), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); return name; };
const written = [];
try {
  if (EVAL) {   // a PNG data URL (or an array of them) is saved as <p>_eval[_i].png, anything else is printed
    const r = await evaluate(EVAL), isPng = (v) => typeof v === 'string' && v.startsWith('data:image/png');
    if (isPng(r)) written.push(save(`${PREFIX}_eval.png`, r));
    else if (Array.isArray(r) && r.length && r.every(isPng)) r.forEach((u, i) => written.push(save(`${PREFIX}_eval_${i}.png`, u)));
    else console.log(JSON.stringify(r, null, 1));
  }
  if (WHAT.has('stats')) {
    const st = await evaluate('AV.stats()');
    st.second = await evaluate('AV.rebuildHash()');
    st.tex = TEX;
    fs.writeFileSync(path.join(OUT, `${PREFIX}_stats.json`), JSON.stringify(st, null, 1));
    written.push(`${PREFIX}_stats.json`);
    const f = st.flip || {};
    for (const k of Object.keys(f)) {
      const iou = f[k].iou, minIou = Math.min(...iou.slice(0, 21));
      console.log(`${k}: IoU vs frame 0, frames 0-20 min ${minIou.toFixed(3)}; frames 21-31 area ${f[k].area.slice(21).join(' ')}; lumps across f0/f10/f20 ${f[k].lumpsAcross_f0_f10_f20.join('/')}`);
    }
    console.log(`bake ${st.ms.toFixed(1)} ms (second ${st.second.ms.toFixed(1)} ms), hash ${st.hash.toString(16)}, second bake identical: ${st.second.same}`);
    if (st.fireG) console.log(`fire G: coverage-weighted mean ${st.fireG.gMean} (column gRef = 0.68 x mean = ${st.fireG.gRef}), SD at 1/4 res ${st.fireG.gSdMip}`);
    if (st.bake) console.log('bake parts: ' + JSON.stringify(st.bake) + (st.second.bake ? '  second: ' + JSON.stringify(st.second.bake) : ''));
  }
  if (WHAT.has('atlas')) for (const ch of ['rgba', 'r', 'g'])
    written.push(save(`${PREFIX}_atlas_${ch}.png`, await evaluate(`AV.atlasPNG({ channel: '${ch}', scale: 0.5 })`)));
  if (WHAT.has('ramps')) written.push(save(`${PREFIX}_ramps.png`, await evaluate('AV.rampsPNG()')));
  if (WHAT.has('lit')) {
    const range = (a, n, s = 1) => [...Array(n).keys()].map(i => a + i * s);
    const phases = { white: [1.15, 0.25], cream: [0.92, 0.45], peach: [0.70, 0.80], orange: [0.55, 0.80], dying: [0.30, 0.80] };
    const sets = { explo: range(0, 32), fume: range(32, 32), gourd: [94, 95, 94, 95] };
    for (const [set, cells] of Object.entries(sets)) for (const [ph, [T, K]] of Object.entries(phases)) {
      if (set === 'gourd' && ph === 'dying') continue;
      written.push(save(`${PREFIX}_lit_${set}_${ph}.png`, await evaluate(`AV.sheetPNG({ cells: ${JSON.stringify(cells)}, cols: ${set === 'gourd' ? 4 : 8}, size: 128, T: ${T}, heatK: ${K} })`)));
    }
    written.push(save(`${PREFIX}_lit_misc.png`, await evaluate(`AV.sheetPNG({ cells: ${JSON.stringify(range(64, 32))}, cols: 8, size: 128, T: 0.9, heatK: 0.6 })`)));
    written.push(save(`${PREFIX}_misc_r.png`, await evaluate(`AV.sheetPNG({ cells: ${JSON.stringify(range(64, 32))}, cols: 8, size: 128, mode: 'r' })`)));
    written.push(save(`${PREFIX}_misc_g.png`, await evaluate(`AV.sheetPNG({ cells: ${JSON.stringify(range(64, 32))}, cols: 8, size: 128, mode: 'g' })`)));
  }
  if (WHAT.has('mock')) for (const ms of TIMES)
    written.push(save(`${PREFIX}_mock_t${ms}.png`, await evaluate(`AV.mockFrame(${ms}, { anchor: ${ANCHOR} })`)));
  if (WHAT.has('compare')) {
    const ref = [null, 16, 36, 54, 67, 95][ANCHOR];
    written.push(save(`${PREFIX}_compare_s${ANCHOR}.png`, await evaluate(`AV.compareSheet({ times: ${JSON.stringify(TIMES)}, anchor: ${ANCHOR}, ref: ${ref} })`)));
  }
} catch (e) { await fail('dump failed in the page: ' + e.message); }

console.log(`wrote ${written.length} files to ${OUT}`);
if (warnings.length) console.log('warnings:\n' + warnings.slice(0, 10).join('\n'));
if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
ws.close();
await quit(errors.length ? 1 : 0);
