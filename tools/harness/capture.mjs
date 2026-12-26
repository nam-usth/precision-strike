// Headless frame capture for the Precision Strike ability, after Defense of the Dominion's test harness
// (virtual clock: rAF stubbed, game._frame driven with synthetic 60 Hz timestamps; frames read from the
// canvas right after a render). Needs no browser pane and no running dev server, so several agents can
// run it at once. Chrome (or Edge) is driven over the DevTools protocol with Node's built-in WebSocket.
//
// Every run casts the whole ability once: game.castStrike((0, 0, 0)) at camera yaw 0 (ABILITY_SPEC 8.3).
//
// Usage:
//   node tools/harness/capture.mjs --out <dir> [--prefix ours]
//        [--times -280,0,40,...]      ms relative to impact k (default: the reference set below)
//        [--strike 1..5]              time the frames from impact k (default 1; --anchor k is an alias)
//        [--cam sc2|sc2old|follow|close|side|top]   camera preset (default sc2: the reference camera, fixed on
//                                     the click; follow: fighter k once it exists; the others frame aim k)
//        [--army 1|0|none]            1 shows the army; 0 hides its units and bars (settings.showArmy = false;
//                                     damage still runs); none disables it before the strike (no units, no
//                                     damage). Default 1, but 0 when --strike or --anchor is given (column
//                                     metrics). --garrison 1|0 is an alias
//        [--solo k]                   debug: only strike k's spawn, release and impact events reach the VFX hub;
//                                     the other fighters and bombs are hidden at creation (damage and meta as usual)
//        [--quality HIGH|LOW] [--seed 1] [--size 1050x658]
//        [--fxonly core,column] [--fxoff ground] [--legacy 1]   strike-VFX layer isolation (window.__fx);
//                                     'old' names the legacy effect as a pseudo-layer (docs/sc2/integration.md)
//        [--swap js/vfx/billows.js=js/vfx/billows.wip.js[,...]]   serve the wip file's bytes at the real URL
//        [--ruler 1]                  a 120 u pole with 10 u bands at aim k + 30 u to the camera's right
//        [--eval "js to run in the page before the strike"]  [--keep-open]
//        [--preload <module>]         a module file under the project root (path relative to it, e.g.
//                                     tools/harness/my_probe.js): after the game is ready and before the
//                                     strike the page runs `await import(<module>)` and, if the module exports
//                                     install(game), awaits install(window.game). --eval cannot do this (it is a
//                                     synchronous eval inside the capture call). meta.preload records it
//   Removed with the ability rework (warned about and ignored): --technique, --angle, --napalm, --squadron.
// Writes <out>/<prefix>_t<ms>.png, <out>/<prefix>_base.png (the scene just before the click: no reticle, no
// fighter, no effect; drawn with dt 0, so it moves no clock; measure.mjs's default baseline) and
// <out>/<prefix>_meta.json. Exit code 0 only if every frame was written
// and the page logged no errors; page errors are printed. Before the run it prints "STALE LIVE: <file>" for
// every js/**/X.wip.js, X.dev.js or X.dbg.js that differs from X.js and is newer (meta.staleWip): that work is
// not in the capture. meta.workFiles lists every such file present.
//
// Timing (ABILITY_SPEC 8.3): the clock advances exactly one simulation tick per rendered frame (alpha ~ 0).
// The frame for label ms is the one rendered after tick I_k + 1 + round(ms * 0.06), counted from the click
// (I_k = impact k's tick, 90..280). A label whose tick is <= 0 is rendered before the click: the harness first
// runs the game that many ticks without a strike (so ms <= -1517 for strike 1 shows the scene before the
// reticles; such a run's absolute sim time is shifted by those ticks). Each frame's age is renderTime - t0_k
// with the planned t0_k = S + I_k / 60 (S = sim time at the click), so frames before impact k have negative
// ages. After the last frame the harness keeps calling game.tick() (no render, no capture) until tick
// I_5 + 1, so every meta records all five impacts and the army's whole story.
//
// Meta (8.3): strike, ability { impactTicks, plan, t0[], S, yaw }, impacts[] { tick, x, z, frac, t0, miss,
// squad }, army { mode, bars, alive, killsPerImpact, kills, hurt, survivors, score } (at tick I_5 + 1),
// base { file, tick, calls } (the _base.png frame), gpu (the WebGL renderer string: which adapter drew the
// frames; captures use the browser's default adapter), programsBefore, programs, memory, aimPx (the five aims, px at
// the capture size), impactPx (aim k, GIF px
// 525 x 329, for measure.mjs), and per frame ms, tick, age, calls, fighters (fighters drawn: object.visible and
// the projected centre inside NDC +-1) and bombs ([{ index, px, landed, visible }], every bomb in game.bombs:
// index = its 0-based lane, px = its drawn position projected, px at the capture size).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes('--' + k);
const list = (s) => (s ? s.split(',').map(x => x.trim()).filter(Boolean) : null);

const OUT = path.resolve(arg('out', path.join(ROOT, 'tools/harness/shots')));
const PREFIX = arg('prefix', 'ours');
// options of the old bombing-technique sim: gone with the ability rework (ABILITY_SPEC 8.3)
for (const k of ['technique', 'angle', 'napalm', 'squadron'])
  if (flag(k)) console.log(`note: --${k} was removed with the ability rework; ignored (every run casts the whole ability)`);
// Reference set: ms after impact, matched to the GIF's 40 ms frames.
const TIMES = (arg('times', '-280,-120,0,40,80,120,200,280,360,480,640,800,1000,1200,1600,2000,2500,3000,3700'))
  .split(',').map(Number);
const CAM = arg('cam', 'sc2');
// --strike k (--anchor k is an alias): frames are timed from impact k
const STRIKE_GIVEN = flag('strike') || flag('anchor');
const STRIKE = Math.min(5, Math.max(1, Number(arg('strike', arg('anchor', 1))) | 0));
const [W, H] = arg('size', '1050x658').split('x').map(Number);
const QUALITY = arg('quality', 'HIGH');
const SEED = Number(arg('seed', 1));
const EVAL = arg('eval', '');
const RULER = arg('ruler', '0') === '1';
// --army 1|0|none (--garrison 1|0 is an alias). Default 1, but 0 with --strike/--anchor: column metrics compare the
// column and its base with the GIF, and units at the ring's edge would join the fire mask.
const ARMY_ARG = arg('army', arg('garrison', null));
const ARMY = ARMY_ARG === null ? (STRIKE_GIVEN ? '0' : '1') : String(ARMY_ARG);
if (!['1', '0', 'none'].includes(ARMY)) { console.error(`--army takes 1, 0 or none (got ${ARMY})`); process.exit(2); }
if (ARMY === '0' && ARMY_ARG === null) console.log('army: hidden (the default with --strike/--anchor; --army 1 shows it)');
const SOLO = flag('solo') ? Math.min(5, Math.max(0, Number(arg('solo', 0)) | 0)) : 0;   // 0: off
const FX = { only: list(arg('fxonly', '')), off: list(arg('fxoff', '')), legacy: arg('legacy', '0') === '1' };
const SWAP = new Map();
for (const pair of list(arg('swap', '')) || []) {
  const [real, wip] = pair.split('=');
  if (!real || !wip) { console.error(`bad --swap entry "${pair}" (want real=wip)`); process.exit(2); }
  const norm = p => '/' + p.replace(/\\/g, '/').replace(/^\/+/, '');
  const file = path.normalize(path.join(ROOT, norm(wip)));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { console.error(`--swap: ${wip} not found under ${ROOT}`); process.exit(2); }
  SWAP.set(norm(real), file);
}
// --preload: resolved against the project root first, then the working directory; it must lie under the root
// (the harness server serves nothing else). PRELOAD is its URL path on that server.
let PRELOAD = null;
if (flag('preload')) {
  const want = arg('preload', '');
  if (!want || want.startsWith('--')) { console.error('--preload needs a module path'); process.exit(2); }
  const file = [path.resolve(ROOT, want), path.resolve(want)].find(f => fs.existsSync(f) && fs.statSync(f).isFile());
  const rel = file ? path.relative(ROOT, file) : '';
  if (!file || !rel || rel.startsWith('..') || path.isAbsolute(rel)) { console.error(`--preload: ${want} is not a file under ${ROOT}`); process.exit(2); }
  PRELOAD = '/' + rel.split(path.sep).join('/');
}
fs.mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------------ stale live files
// A builder's js/**/X.wip.js (or X.dev.js, X.dbg.js) that differs from X.js and was saved after it means the
// live tree (what this capture shows, unless --swap serves that file) is behind the builder's work. Printed up
// front as "STALE LIVE: ..." and listed in meta.staleWip, so nobody judges a whole round on stubs again. Every
// such work file present, stale or not, is listed in meta.workFiles (none should remain after a round).
const hhmm = (ms) => {
  const d = new Date(ms), now = new Date(), p = (n) => String(n).padStart(2, '0');
  const day = d.toDateString() === now.toDateString() ? '' : `${p(d.getMonth() + 1)}-${p(d.getDate())} `;
  return `${day}${p(d.getHours())}:${p(d.getMinutes())}`;
};
const WORK_FILE = /\.(wip|dev|dbg)\.js$/;
const WORK_FILES = [];
function findStaleWip() {
  const stale = [];
  const walk = (dir) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const file = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'libs') walk(file); continue; }
      const mk = WORK_FILE.exec(e.name);
      if (!mk) continue;
      WORK_FILES.push(path.relative(ROOT, file).replace(/\\/g, '/'));
      const live = file.slice(0, -mk[0].length) + '.js';
      try {
        const sw = fs.statSync(file), sl = fs.statSync(live);
        if (sw.mtimeMs <= sl.mtimeMs || fs.readFileSync(file).equals(fs.readFileSync(live))) continue;
        const rel = (f) => path.relative(ROOT, f).replace(/\\/g, '/');
        stale.push({ live: rel(live), wip: rel(file), kind: mk[1], wipTime: new Date(sw.mtimeMs).toISOString(), liveTime: new Date(sl.mtimeMs).toISOString(),
                     wipHHMM: hhmm(sw.mtimeMs), liveHHMM: hhmm(sl.mtimeMs), swapped: SWAP.get('/' + rel(live)) === path.normalize(file) });
      } catch { /* no live file next to the wip, or it vanished mid-save: nothing to compare */ }
    }
  };
  walk(path.join(ROOT, 'js'));
  return stale;
}
const STALE = findStaleWip();
for (const s of STALE)
  console.log(`STALE LIVE: ${s.live} (${s.kind} ${s.wipHHMM} vs live ${s.liveHHMM})${s.swapped ? ' - this run serves the work file through --swap' : ''}`);

// ------------------------------------------------------------------ static server on a free port
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.obj': 'text/plain; charset=utf-8' };
const served = new Set();
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/favicon.ico') { res.writeHead(204).end(); return; }
  const swapped = SWAP.get(p);
  const file = swapped || path.normalize(path.join(ROOT, p === '/' ? 'index.html' : p));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  let body;
  try { body = await readFile(file); } catch { res.writeHead(404).end(); return; }
  if (swapped) served.add(p);
  // the type comes from the requested URL, so a .wip.js file is still served as JavaScript
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-store' }).end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

// ------------------------------------------------------------------ browser
const CANDIDATES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const exe = process.env.HARNESS_BROWSER || CANDIDATES.find(f => fs.existsSync(f));
if (!exe) { console.error('no Chrome/Edge found; set HARNESS_BROWSER'); process.exit(2); }
// Browser profiles: one ps-harness-* folder per run in the temp dir (about 20 MB each). Until 2026-11-20 the
// rm in cleanup() sat in a setTimeout that never ran (process.exit came first), so every run left its profile
// behind and filled C: (357 folders). Now shutdown() waits for the browser to go and removes it, and each run
// first sweeps folders left by older runs (crashes, killed runs): only those untouched for 2 hours, so a capture
// running in parallel never loses its profile.
const PROFILE_SWEEP_MS = 2 * 3600 * 1000;
try {
  for (const e of fs.readdirSync(os.tmpdir(), { withFileTypes: true })) {
    if (!e.isDirectory() || !/^ps-harness-[A-Za-z0-9]{6}$/.test(e.name)) continue;
    const dir = path.join(os.tmpdir(), e.name);
    try { if (Date.now() - fs.statSync(dir).mtimeMs > PROFILE_SWEEP_MS) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 2 }); } catch {}
  }
} catch { /* temp dir unreadable: nothing to sweep */ }
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ps-harness-'));
const chrome = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${W},${H}`,
  '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--no-first-run', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
const rmProfile = () => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); } catch {} };
let cleaned = false;
// Synchronous last resort (the 'exit' hook): the browser's child processes may still hold files, so the rm can fail.
const cleanup = () => {
  if (cleaned) return; cleaned = true;
  try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
  rmProfile();
};
// Every planned exit: close the browser, wait (at most 5 s) until its process is gone, then remove its profile.
const shutdown = async () => {
  if (cleaned) return; cleaned = true;
  const gone = chrome.exitCode !== null ? Promise.resolve() : new Promise(r => chrome.once('exit', r));
  // Ask the browser itself to close: the process started here may be only its launcher, and killing that left the
  // real browser (about 300 MB) running after every capture (2026-12-26).
  try {
    const v = await (await fetch(`http://127.0.0.1:${devPort}/json/version`)).json(), b = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise((r, j) => { b.onopen = r; b.onerror = j; });
    b.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
    await new Promise(r => { b.onclose = r; setTimeout(r, 4000); });
  } catch { /* it never started, or is gone already */ }
  try { chrome.kill(); } catch {}
  await Promise.race([gone, new Promise(r => setTimeout(r, 5000))]);
  await new Promise(r => setTimeout(r, 300));   // its GPU/renderer children exit right after it
  try { server.close(); } catch {}
  rmProfile();
};
process.on('exit', cleanup);

const portFile = path.join(profile, 'DevToolsActivePort');
let devPort = 0;
for (let i = 0; i < 200 && !devPort; i++) {
  await new Promise(r => setTimeout(r, 100));
  // (the browser may still be writing it: EBUSY or a half-written line just means "try again")
  try { if (fs.existsSync(portFile)) devPort = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]) || 0; } catch { devPort = 0; }
}
if (!devPort) { console.error('browser did not start'); await shutdown(); process.exit(2); }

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
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
// Virtual clock before any page script runs: rAF never fires on its own, Math.random is seeded, and
// window.__fx carries the layer isolation flags the hub reads at init.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__harness = true;
  window.__fx = ${JSON.stringify(FX)};
  window.requestAnimationFrame = () => 0;
  (() => { let s = ${SEED} >>> 0 || 1; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; })();
` });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?harness=1` });

const t0 = Date.now();
let ready = false;
while (!ready && Date.now() - t0 < 60000) {
  await new Promise(r => setTimeout(r, 250));
  try { ready = await evaluate(`!!(window.game && game.healthBars && game.stage && game._last !== undefined && game.assets)`); } catch {}
}
if (!ready) { console.error('game did not initialise in 60 s', errors.join('\n')); ws.close(); await shutdown(); process.exit(1); }

// ------------------------------------------------------------------ --preload (before the capture call)
let preload = null;
if (PRELOAD) {
  try {
    preload = await evaluate(`(async () => {
      const m = await import(${JSON.stringify(PRELOAD)});
      const install = typeof m.install === 'function';
      const value = install ? await m.install(window.game) : undefined;
      let result = null;
      try { result = value === undefined ? null : JSON.parse(JSON.stringify(value)); } catch (e) { result = String(value); }
      return { module: ${JSON.stringify(PRELOAD)}, exports: Object.keys(m), install, result };
    })()`);
  } catch (e) {
    console.error(`--preload ${PRELOAD} failed in the page:`, e.message);
    if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
    ws.close(); await shutdown(); process.exit(1);
  }
  console.log(`preload: ${PRELOAD} imported${preload.install ? ', install(game) awaited' : ' (no install export)'}`);
}

/// ------------------------------------------------------------------ the capture, run inside the page
// Runs synchronously from the strike to tick I_5 + 1, so each toDataURL reads the frame just rendered.
function pageCapture(cfg) {
  const game = window.game, st = game.stage, SP = game.strikePlan;
  if (!SP || typeof game.castStrike !== 'function') throw new Error('this page has no castStrike / strikePlan (the ability is not integrated)');
  document.getElementById('start-screen').hidden = true;
  // Post's MSAA watchdog reads wall-clock frame times and can rebuild the render targets mid-capture (8.3)
  if (st.post) st.post._watchFrameRate = () => {};
  if (st.quality !== cfg.quality) {   // as key Q does (game.setQuality also re-compiles the lit programs)
    if (game.setQuality) game.setQuality(cfg.quality); else st.setQuality(cfg.quality);
  }
  if (cfg.army === '0') game.settings.showArmy = false;                // (the units still take damage)
  if (cfg.army === 'none' && game.army) game.army.enabled = false;     // (no units, no damage)
  if (cfg.eval) (0, eval)(cfg.eval);

  const k = cfg.strike, K = k - 1;
  const click = { x: 0, z: 0 };
  const yaw = st._theta || 0;
  // GIF strike points: ground offset G[k] from the screen-centre ground point (x right, z toward the viewer), u,
  // derived from the ability's own aim offsets: the click sits at GC from the screen centre
  const GC = [1.8, 7.4];
  const G = [null, ...SP.AIM_OFFSETS.map(([ox, oz]) => [ox + GC[0], oz + GC[1]])];
  const pre = SP.planStrike(click, yaw);   // pure: where the ability will aim, before anything exists
  const aimK = { x: pre.plan[K].aim.x, z: pre.plan[K].aim.z };
  let ability = null;
  const fighterK = () => (ability && ability.aircraft[K]) || null;
  const camAt = {
    // SC2's default game camera (SPEC 0.3): pitch 56°, FOV 27°, 340 u; the click on the GIF's centroid point
    sc2: () => {
      const T = { x: click.x - GC[0], z: click.z - GC[1] };
      return { eye: [T.x, 281.9, T.z + 190.1], at: [T.x, 0, T.z], fov: 27 };
    },
    // the harness's pre-SPEC preset (kept for comparisons with older captures)
    sc2old: () => ({ eye: [aimK.x - 20, 230, aimK.z + 165], at: [aimK.x - 4, 8, aimK.z + 4], fov: 32 }),
    follow: () => {
      const f = fighterK();
      const p = f && f.object ? f.object.position : { x: aimK.x, y: 60, z: aimK.z };
      return { eye: [p.x, p.y + 60, p.z + 75], at: [p.x, p.y, p.z], fov: 32 };
    },
    close: () => ({ eye: [aimK.x - 10, 120, aimK.z + 95], at: [aimK.x, 12, aimK.z], fov: 32 }),
    side: () => ({ eye: [aimK.x - 170, 45, aimK.z + 60], at: [aimK.x, 25, aimK.z], fov: 40 }),
    top: () => ({ eye: [aimK.x, 330, aimK.z + 1], at: [aimK.x, 0, aimK.z], fov: 32 }),
  };
  const camFn = camAt[cfg.cam] || camAt.sc2;
  const orig = st.updateCamera.bind(st);
  const applyCam = () => {
    const c = camFn(), o = st.cameraOffset || { x: 0, y: 0, z: 0 };   // (cameraFx's offset, 0 since SHAKE_U = 0)
    if (st.camera.fov !== c.fov) { st.camera.fov = c.fov; st.camera.updateProjectionMatrix(); }
    st.camera.position.set(c.eye[0] + o.x, c.eye[1] + o.y, c.eye[2] + o.z);
    st.camera.lookAt(c.at[0] + o.x, c.at[1] + o.y, c.at[2] + o.z);
    st.camera.updateMatrixWorld();
  };
  st.updateCamera = dt => { orig(dt); applyCam(); };
  applyCam();

  // impacts (whether or not the hub runs) and the army's result of each
  const impacts = [], armyHits = [];
  let tick0 = 0;
  const det = game._detonate.bind(game);
  game._detonate = (bomb, x, z, frac = 1) => {
    const lane = bomb.squad ? bomb.squad.index : null;
    const aim = ability && lane !== null && ability.plan[lane] ? ability.plan[lane].aim : (bomb.target || { x: NaN, z: NaN });
    impacts.push({ tick: Math.round(game._simTime * 60) - tick0 + 1, x, z, frac, t0: game._simTime + frac / 60,
                   miss: Math.hypot(x - aim.x, z - aim.z), squad: lane });
    return det(bomb, x, z, frac);
  };
  if (game.army) {
    const imp = game.army.impact.bind(game.army);
    game.army.impact = (x, z, t0, y) => {
      const r = imp(x, z, t0, y);
      armyHits.push({ kills: r.kills.map(u => u.slot), hurt: r.hits.map(u => [u.slot, Math.floor(u.hp), u.maxHp]), score: r.score });
      return r;
    };
  }

  // --solo k: only strike k's events reach the hub; the other fighters and bombs are hidden at creation
  const soloHidden = [];
  if (cfg.solo) {
    const keep = cfg.solo - 1;
    const laneOf = o => (o && o.squad ? o.squad.index : o && o.lane ? o.lane.index : null);
    if (game.fx) {
      const fx = game.fx;
      for (const name of ['spawn', 'release', 'impact']) {
        const fn = fx[name].bind(fx);
        fx[name] = info => ((name === 'impact' ? (info.squad ? info.squad.index : null) : laneOf(info.aircraft)) === keep ? fn(info) : null);
      }
    }
    const spawnFighter = game.spawnFighter.bind(game);
    game.spawnFighter = (lane, squad) => {
      const a = spawnFighter(lane, squad);
      if (lane.index !== keep && a && a.object) { a.object.visible = false; soloHidden.push(a.object); }
      return a;
    };
    const releaseBomb = game.releaseBomb.bind(game);
    game.releaseBomb = (aircraft, ...rest) => {
      const b = releaseBomb(aircraft, ...rest);
      if (laneOf(aircraft) !== keep && b && b.object) { b.object.visible = false; soloHidden.push(b.object); }
      return b;
    };
    const render = st.render.bind(st);
    st.render = () => { for (const o of soloHidden) o.visible = false; render(); };
  }

  // optional ruler, rendered once before the program count is read. It stands 30 u to the camera's right on the
  // ground plane, so it is beside the column, at the column's depth, in every preset (SPEC 3.1 reads the side view
  // against it). It used to stand at world x + 30, which is screen-right only for sc2 at yaw 0 (unchanged there: the
  // camera's right vector is exactly (1, 0, 0)); in the side view that put it 30 u behind the column.
  if (cfg.ruler) {
    const box = new THREE.BoxGeometry(1, 10, 1);
    const mats = [new THREE.MeshBasicMaterial({ color: 0xffffff }), new THREE.MeshBasicMaterial({ color: 0x202020 })];
    const right = new THREE.Vector3().setFromMatrixColumn(st.camera.matrixWorld, 0);
    right.y = 0; right.normalize();
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(box, mats[i & 1]);
      m.position.set(aimK.x + 30 * right.x, 5 + 10 * i, aimK.z + 30 * right.z);
      st.scene.add(m);
    }
  }
  // The scene before the click, the reticle-free baseline measure.mjs uses by default (judged round 1): drawn the
  // way the game draws a frame (army visibility, layers, terrain), but with dt 0, so no tick runs and the strike's
  // clock is the same as without it. A labelled frame before the click (ms <= -1517 for strike 1) needs ticks
  // before the cast, which shifts the run's absolute sim time and with it every later frame's time-keyed detail;
  // this frame does not (the strike frames stay byte-identical). Written as <prefix>_base.png; meta.base.
  const T0 = performance.now(); game._last = T0; game._acc = 0; game._frame(T0);
  const baseShot = { url: st.renderer.domElement.toDataURL('image/png'), simTick: Math.round(game._simTime * 60), calls: st.renderer.info.render.calls };
  st.render();
  const programsBefore = st.renderer.info.programs.length;
  const mem = () => ({ geometries: st.renderer.info.memory.geometries, textures: st.renderer.info.memory.textures });
  const memBefore = mem();

  // ---- per-frame records
  const canvas = st.renderer.domElement, ndc = new THREE.Vector3();
  const px = p => {
    ndc.set(p.x, p.y || 0, p.z).project(st.camera);
    return ndc.z < 1 ? [+((ndc.x + 1) / 2 * cfg.W).toFixed(2), +((1 - ndc.y) / 2 * cfg.H).toFixed(2)] : null;
  };
  const fighters = () => {
    let n = 0;
    for (const a of game.aircraft) {
      const o = a.object;
      if (!o || !o.visible) continue;
      ndc.copy(o.position).project(st.camera);
      if (ndc.z < 1 && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1) n++;
    }
    return n;
  };
  const bombs = () => game.bombs.map(b => ({ index: b.squad ? b.squad.index : null, px: px(b.object ? b.object.position : b.pos),
                                              landed: !!b.landed, visible: !!(b.object && b.object.visible) }));
  const shot = ms => ({ ms, simTick: Math.round(game._simTime * 60), renderTime: game.renderTime, calls: st.renderer.info.render.calls,
                        fighters: fighters(), bombs: bombs(), url: canvas.toDataURL('image/png') });

  // ---- the strike
  const DT = 1000 / 60 + 1e-6;   // one tick per frame, alpha ~ 0
  let T = performance.now(); game._last = T; game._acc = 0;
  const Ik = pre.impactTicks[K];
  const wantOf = ms => Ik + 1 + Math.round(ms * 0.06);
  const minWant = Math.min(...cfg.times.map(wantOf));
  const preRoll = minWant <= 0 ? 1 - minWant : 0;   // ticks run before the click, for labels before it
  const shots = new Array(cfg.times.length).fill(null);
  for (let j = 1; j <= preRoll; j++) {
    T += DT; game._frame(T);
    cfg.times.forEach((ms, i) => { if (wantOf(ms) === j - preRoll) shots[i] = shot(ms); });
  }

  tick0 = Math.round(game._simTime * 60);
  const S = game._simTime;
  ability = game.castStrike(new THREE.Vector3(click.x, 0, click.z));
  if (!ability) throw new Error('castStrike refused the strike (in-flight cap)');
  const ticks = () => Math.round(game._simTime * 60) - tick0;
  const t0s = ability.impactTicks.map(I => S + I / 60);
  const last = ability.impactTicks[ability.impactTicks.length - 1];

  // the army at tick I_5 + 1 (after the last impact, before any refill)
  let armyEnd = null;
  const snapArmy = () => {
    if (armyEnd || ticks() < last + 1) return;
    const a = game.army;
    armyEnd = a ? { alive: a.alive(), survivors: a.units.filter(u => u.alive).map(u => u.slot), score: game.score,
                    stats: { ...game.stats } } : null;
  };

  applyCam();
  const aimPx = ability.plan.map(l => px(l.aim));
  const gif = p => { ndc.set(p.x, 0, p.z).project(st.camera); return [(ndc.x + 1) / 2 * 525, (1 - ndc.y) / 2 * 329]; };
  const impactPx = gif(ability.plan[K].aim);

  for (let i = 0; i < cfg.times.length; i++) {
    if (shots[i]) continue;
    const want = wantOf(cfg.times[i]);
    let guard = 0;
    while (ticks() < want && guard++ < 100000) { T += DT; game._frame(T); snapArmy(); }
    shots[i] = shot(cfg.times[i]);
  }
  const programs = st.renderer.info.programs.length, calls = st.renderer.info.render.calls;
  // keep stepping (no render, no capture) until every impact has happened
  let guard = 0;
  while (ticks() < last + 1 && guard++ < 100000) { game.tick(); snapArmy(); }
  const frames = shots.map(({ simTick, renderTime, ...f }) => ({ ...f, tick: simTick - tick0, age: (renderTime - t0s[K]) * 1000 }));

  let fx = null;
  try { fx = game.fx ? game.fx.stats() : null; } catch (e) { fx = { error: String(e) }; }
  const plan = ability.plan.map(l => JSON.parse(JSON.stringify(l)));
  return {
    base: { url: baseShot.url, tick: baseShot.simTick - tick0, calls: baseShot.calls },
    strike: k, impactTick: Ik, preRoll, yaw,
    ability: { id: ability.id, impactTicks: ability.impactTicks.slice(), plan, t0: t0s, S, yaw: ability.yaw, center: ability.center },
    canvas: [canvas.width, canvas.height], impactPx, aimPx, gifOffsets: G.slice(1), frames, impacts,
    army: game.army ? { mode: cfg.army, bars: game.settings.healthBars, enabled: game.army.enabled, visible: game.army.visible,
                        killsPerImpact: armyHits.map(h => h.kills.length), kills: armyHits.map(h => h.kills),
                        hurt: armyHits.map(h => h.hurt), scorePerImpact: armyHits.map(h => h.score),
                        alive: armyEnd ? armyEnd.alive : null, survivors: armyEnd ? armyEnd.survivors : null,
                        score: armyEnd ? armyEnd.score : null, stats: armyEnd ? armyEnd.stats : null } : null,
    programsBefore, programs, programsEnd: st.renderer.info.programs.length, memory: { before: memBefore, after: mem() },
    info: { calls, programs },
    fxLoaded: game.fx ? game.fx.loaded : [], fx, theme: st.themeName ?? null,
    gpu: (() => { const gl = st.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info');
                  return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })(),
  };
}

const cfg = { quality: QUALITY, eval: EVAL, strike: STRIKE, cam: CAM, ruler: RULER, army: ARMY, solo: SOLO, times: TIMES, W, H };
let result;
try { result = await evaluate(`(${pageCapture.toString()})(${JSON.stringify(cfg)})`); }
catch (e) { console.error('capture failed in the page:', e.message); if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n')); ws.close(); await shutdown(); process.exit(1); }

for (const f of result.frames) {
  const name = `${PREFIX}_t${f.ms < 0 ? 'm' + (-f.ms) : f.ms}.png`;
  fs.writeFileSync(path.join(OUT, name), Buffer.from(f.url.slice(f.url.indexOf(',') + 1), 'base64'));
}
const baseName = `${PREFIX}_base.png`;
fs.writeFileSync(path.join(OUT, baseName), Buffer.from(result.base.url.slice(result.base.url.indexOf(',') + 1), 'base64'));
const meta = { ...result, base: { file: baseName, tick: result.base.tick, calls: result.base.calls },
               frames: result.frames.map(({ url, ...f }) => f), cam: CAM, anchor: STRIKE, size: [W, H], quality: QUALITY,
               seed: SEED, solo: SOLO, fxFlags: FX,
               swap: Object.fromEntries([...SWAP].map(([k, v]) => [k, path.relative(ROOT, v).replace(/\\/g, '/')])),
               swapServed: [...served], staleWip: STALE, workFiles: WORK_FILES, errors, warnings, ...(PRELOAD ? { preload } : {}) };
fs.writeFileSync(path.join(OUT, `${PREFIX}_meta.json`), JSON.stringify(meta, null, 2));
const unserved = [...SWAP.keys()].filter(k => !served.has(k));
const im = result.impacts;
console.log(`wrote ${result.frames.length} frames to ${OUT} (strike ${result.strike}, impact ticks [${im.map(i => i.tick).join(',')}], ` +
            `max miss ${im.length ? Math.max(...im.map(i => i.miss)).toExponential(1) : '-'} u, canvas ${result.canvas.join('x')}, ` +
            `draw calls ${result.info.calls}, programs ${result.programsBefore} -> ${result.programs}, fx [${result.fxLoaded.join(',')}])`);
if (result.army) console.log(`army (${result.army.mode}): kills per impact [${result.army.killsPerImpact.join(',')}], ` +
                             `survivors [${(result.army.survivors || []).join(',')}], score ${result.army.score}`);
if (unserved.length) console.log('note: --swap target never requested: ' + unserved.join(', '));
const staleShown = STALE.filter(s => !s.swapped);
if (staleShown.length) console.log(`NOTE: ${staleShown.length} live file(s) older than their differing work file, so this capture does not show ` +
                                   `that work: ${staleShown.map(s => s.live).join(', ')} (meta.staleWip)`);
if (result.programs !== result.programsBefore) console.log(`NOTE: programs changed during the strike (${result.programsBefore} -> ${result.programs})`);
if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
if (!flag('keep-open')) { ws.close(); await shutdown(); }
process.exit(errors.length ? 1 : 0);
