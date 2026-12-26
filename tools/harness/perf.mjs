// Headless performance check of the Precision Strike ability (ABILITY_SPEC 8.5, acceptance 10.5 P1-P5).
// Same browser set-up as capture.mjs (headless Chrome over CDP, static server on a free port, rAF
// stubbed, seeded Math.random), the MSAA watchdog switched off (8.3), then, inside the game page, one
// tick per frame and every frame synchronised to the GPU (a 1-pixel read):
//   0. the default view before any strike: draw calls with the army, and without it (army.enabled = false,
//      what capture's --army none does); the difference is the army's calls (P2: 11 HIGH, 6 LOW);
//   1. one ability at the origin: peak calls, frame ms, fx.stats().ms, and fx ms while its 5 strikes are live;
//   2. two abilities 800 ms apart at (0, 0) and (120, 0): peak calls, sprites dropped (must be 0);
//   3. three abilities 800 ms apart at (0, 0), (120, 0), (-120, 0): peak calls, frame p95;
//   4. the cap: six abilities 800 ms apart along x = -200 ... 200, plus a seventh cast while all six are in
//      flight, which must be refused; not gated on calls or time (errors, compiles, P5 and the refusal are);
//      its sprite drops are reported, and none may be an aircraft sprite (a fighter's or a falling bomb's: 7.4,
//      drops only from the oldest strikes; the hub counts them, strikeFx.js PRIORITY), in any run;
//   every run: impacts at the planned ticks, programs and GPU memory (geometries, textures) unchanged (P4, P5),
//   army.step + army.draw time (totals over the run's first 300 frames; the gate is their median over runs 1-3);
//   5. sprite microbench on the live engine: 3000 sprites (2048 VOLUME + 952 SPARK), begin/put/end
//      repeated, sort and upload ms, JS heap growth (garbage), GPU upload+draw cost of the batch;
//   6. program identity across the quality and theme switches (the sprite program must survive);
//   7. tools/bench_page.js __cost(): two abilities in flight; median / p95 frame cost, peak calls, compiles.
//      A thrown __cost fails the run.
// Settle (--settle <s>, default 23): runs 1-4, and __cost after them, start after this many seconds of unmeasured
// frames, each synced to the GPU as a timed frame is, so each run measures its own scenario, from the state the
// warm-up left, and not what the run before left behind. Two things were left behind with the old settle (7 s of
// unsynced frames, and none before __cost), both measured on 2026-12-01 on the RTX 3050 Ti:
//   - the scorch decals: groundFx.js holds a mark 15 s and fades it over 10 s, 25 s after its impact, and a run
//     ends 200 ticks (3.3 s) after its last impact, so 23 s lets every mark of the run before fade out (the
//     effects, the army's wrecks and its first refill are over well before). Drawn with the scorch mesh shown and
//     hidden in turns, the 15 marks of a three-ability run still cost 0.7 ms of GPU per frame 7 s after it, the
//     30 of the stress run 0.9 ms;
//   - a warmer GPU: unsynced frames keep it busy without the gap a synced frame leaves. In the same sequence
//     (warm-up, then one, two and three abilities with 23 s settles), four page loads alternating unsynced and
//     synced settles put the idle floor just before the three-ability run at 9.7-9.9 ms median (p95 11.2-11.4)
//     after unsynced settles and 9.3-9.5 (10.1-10.7) after synced ones.
// --settle 7 gives the old length (synced).
// Or, with --bench <png>: load tools/sprites-bench.html and save a screenshot (and its stats).
//
// GPU (--gpu): the frame-time gates (threeAbilitiesFrameP95 and frameP95, 16.7 ms on HIGH) are 60 Hz budgets
// for the ability's cost, so they are measured on a GPU where the scene without a strike fits in a frame. On a
// dual-GPU laptop headless Chrome renders on the integrated GPU by default. There (Intel Iris Xe, 2026-12-01)
// the HIGH scene with no strike already takes 19 ms median and 21 ms p95, as it did before the rework
// (docs/sc2/sprites.md). So --gpu high (the default) starts Chrome with --force_high_performance_gpu, which
// picks the discrete GPU if there is one; with no discrete GPU the flag changes nothing. --gpu default keeps
// Chrome's own choice. The WebGL renderer is printed and saved (result.gpu), next to the idle floor. Draw calls,
// drops, compiles and memory do not depend on the GPU. capture.mjs stays on Chrome's default GPU, because its
// PNGs are compared byte for byte with earlier sheets.
// Warm-up (--warm <s>, default 25): a laptop GPU boosts for the first seconds of load and then settles to its
// sustained clock (the RTX 3050 Ti here: P0 at 33-37 W for about 12 s, then P5 at its 20 W limit), so timings
// taken right after an idle spell were up to 2x faster than the same frames a minute later. Before the first
// timed frame perf.mjs renders synced frames of the idle scene for this many seconds, so every timed frame is in
// the sustained state, the one a game session spends its time in. Each run also times 120 idle frames just
// before its first cast (idleBefore), so its frame times can be read against the floor in the same state.
// GPU state: when nvidia-smi is on the PATH, it samples the NVIDIA GPU every 500 ms while the game runs (from the
// warm-up to the end of __cost) and the report prints its power state next to the frame gates: P-state, graphics
// and memory clocks, the enforced power limit against the default, and how often the driver capped the clocks
// for power or temperature (result.gpuState). The frame times on a laptop GPU follow that state: on 2026-12-01
// the RTX 3050 Ti sat in P5 with its power limit at 20 W of a 35 W default, "SW power cap" and "SW thermal
// slowdown" active and the memory clock at 810 MHz of 5501, and the same idle frame took 8.7 to 13.3 ms within one
// session. The page also notes the wall-clock time at which each phase starts (warm, one, two, three, stress,
// micro, switch, end, then cost; result.phases), and the report prints the GPU state per phase
// (result.gpuState.phases), so a run whose floor moves shows when and how. Each run's per-frame times are saved as
// msSeries and idleSeries. The gates do not read any of it.
//
// Usage:
//   node tools/harness/perf.mjs [--frames 700] [--quality HIGH|LOW] [--legacy 1] [--size 1050x658]
//        [--swap js/vfx/sprites.js=js/vfx/sprites.wip.js[,...]] [--skip cost,multi,stress,micro,switch]
//        [--gpu high|default] [--warm 25] [--settle 23] [--json out.json]
//   node tools/harness/perf.mjs --bench out.png [--bench-query "t=1.2&hdr=0&q=LOW&stress=1"] [--size 1280x720]
// Prints a summary and the JSON; exit 1 on page errors or a failed budget (see BUDGET; the HIGH-only gates
// are skipped with --quality LOW, which uses the LOW budgets where 10.5 has them).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const list = (s) => (s ? s.split(',').map(x => x.trim()).filter(Boolean) : []);

const BENCH = arg('bench', '');
const BENCH_Q = arg('bench-query', '');
const FRAMES = Number(arg('frames', 700));
const QUALITY = arg('quality', 'HIGH');
const LEGACY = arg('legacy', '0') === '1';
const SKIP = new Set(list(arg('skip', '')).map(k => (k === 'squad' ? 'multi' : k)));   // (squad: the old name of multi)
const JSON_OUT = arg('json', '');
const GPU = arg('gpu', 'high');
if (GPU !== 'high' && GPU !== 'default') { console.error(`--gpu must be high or default, not ${GPU}`); process.exit(2); }
const WARM = Number(arg('warm', 25));
if (!(WARM >= 0)) { console.error('--warm must be a number of seconds >= 0'); process.exit(2); }
const SETTLE = Number(arg('settle', 23));
if (!(SETTLE >= 0)) { console.error('--settle must be a number of seconds >= 0'); process.exit(2); }
const SETTLE_FRAMES = Math.round(SETTLE * 60);
const [W, H] = arg('size', BENCH ? '1280x720' : '1050x658').split('x').map(Number);
const BUDGET = { abilityCalls: 85, abilityCallsLow: 60, twoAbilitiesCalls: 95, twoAbilitiesDropped: 0,
  threeAbilitiesCalls: 105, threeAbilitiesFrameP95: 16.7, preStrikeCalls: 40, armyCalls: 11, armyCallsLow: 6,
  fxMs5: 1.5, armyMs: 0.2, frameP95: 16.7, sortUpload3000: 0.5 };
const SWAP = new Map();
for (const pair of list(arg('swap', ''))) {
  const [real, wip] = pair.split('=');
  const norm = p => '/' + p.replace(/\\/g, '/').replace(/^\/+/, '');
  const file = path.normalize(path.join(ROOT, norm(wip || '')));
  if (!real || !wip || !file.startsWith(ROOT) || !fs.existsSync(file)) { console.error(`bad --swap entry "${pair}"`); process.exit(2); }
  SWAP.set(norm(real), file);
}

// ------------------------------------------------------------------ static server
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.obj': 'text/plain; charset=utf-8' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/favicon.ico') { res.writeHead(204).end(); return; }
  const file = SWAP.get(p) || path.normalize(path.join(ROOT, p === '/' ? 'index.html' : p));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  let body;
  try { body = await readFile(file); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

// ------------------------------------------------------------------ browser
const CANDIDATES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const exe = process.env.HARNESS_BROWSER || CANDIDATES.find(f => fs.existsSync(f));
if (!exe) { console.error('no Chrome/Edge found; set HARNESS_BROWSER'); process.exit(2); }
// Browser profiles: one ps-perf-* folder per run in the temp dir (15-100 MB each). The rm in cleanup() sat in a
// setTimeout that never ran (process.exit came first), so every run left its profile behind (2026-12-01: 27
// folders, 1.1 GB, with C: almost full). As in capture.mjs: shutdown() waits for the browser to go and removes
// its profile, and each run first sweeps ps-perf-* folders left by older runs (crashes, killed runs) that nobody
// has touched for 2 hours, so a run in parallel never loses its profile.
const PROFILE_SWEEP_MS = 2 * 3600 * 1000;
try {
  for (const e of fs.readdirSync(os.tmpdir(), { withFileTypes: true })) {
    if (!e.isDirectory() || !/^ps-perf-[A-Za-z0-9]{6}$/.test(e.name)) continue;
    const dir = path.join(os.tmpdir(), e.name);
    try { if (Date.now() - fs.statSync(dir).mtimeMs > PROFILE_SWEEP_MS) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 2 }); } catch {}
  }
} catch { /* temp dir unreadable: nothing to sweep */ }
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ps-perf-'));
const chrome = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${W},${H}`,
  '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--no-first-run', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--mute-audio', '--enable-precise-memory-info',
  '--js-flags=--expose-gc', ...(GPU === 'high' ? ['--force_high_performance_gpu'] : []), 'about:blank'], { stdio: 'ignore' });
const rmProfile = () => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); } catch {} };
let cleaned = false;
let gpuSampler = null;   // nvidia-smi while the game runs (startGpuSampler), or null
// Synchronous last resort (the 'exit' hook): the browser's child processes may still hold files, so the rm can fail.
const cleanup = () => {
  if (cleaned) return; cleaned = true;
  gpuSampler?.stop();
  try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
  rmProfile();
};
// Every planned exit: close the browser, wait (at most 5 s) until its process is gone, then remove its profile.
const shutdown = async () => {
  if (cleaned) return; cleaned = true;
  gpuSampler?.stop();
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
const waitFor = async (expr, ms = 60000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { await new Promise(r => setTimeout(r, 250)); try { if (await evaluate(expr)) return true; } catch {} }
  return false;
};
const finish = async (code) => { try { ws.close(); } catch {} await shutdown(); process.exit(code); };   // (callers await it)

await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

// ------------------------------------------------------------------ bench screenshot mode
if (BENCH) {
  const q = new URLSearchParams(BENCH_Q); if (!q.has('raf')) q.set('raf', '0'); if (!q.has('t')) q.set('t', '0.6');
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/tools/sprites-bench.html?${q}` });
  if (!await waitFor(`!!(window.__bench && (window.__bench.ready || window.__bench.state.errors.length))`)) { console.error('bench did not load', errors.join('\n')); await finish(1); }
  const stats = await evaluate(`(() => { const b = window.__bench; if (!b.ready) return { errors: b.state.errors };
    const t = b.state.t; let st; for (let i = 0; i < 3; i++) st = b.frame(t);   // (labels settle)
    // timing: 60 more frames at the same time
    const ms = []; for (let i = 0; i < 60; i++) { const a = performance.now(); b.frame(t); ms.push(performance.now() - a); }
    ms.sort((x, y) => x - y); st = b.frame(t);
    return { ...st, frameMsMedian: ms[30], errors: b.state.errors }; })()`);
  await new Promise(r => setTimeout(r, 200));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(path.dirname(path.resolve(BENCH)), { recursive: true });
  fs.writeFileSync(path.resolve(BENCH), Buffer.from(shot.data, 'base64'));
  console.log(`bench screenshot: ${path.resolve(BENCH)}`);
  console.log(JSON.stringify(stats));
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  await finish(errors.length || (stats.errors && stats.errors.length) ? 1 : 0);
}

// ------------------------------------------------------------------ GPU state (nvidia-smi, optional)
// One CSV line per NVIDIA GPU every 500 ms; only the first GPU's lines are kept. No nvidia-smi (or a query this
// driver refuses): no lines, and result.gpuState is null.
const SMI_FIELDS = ['index', 'pstate', 'clocks.gr', 'clocks.mem', 'clocks.max.mem', 'enforced.power.limit', 'power.default_limit',
  'power.draw', 'temperature.gpu', 'clocks_event_reasons.sw_power_cap', 'clocks_event_reasons.sw_thermal_slowdown'];
function startGpuSampler() {
  const rows = [];
  let proc = null, buf = '';
  try {
    proc = spawn('nvidia-smi', [`--query-gpu=${SMI_FIELDS.join(',')}`, '--format=csv,noheader,nounits', '-lms', '500'],
                 { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  } catch { return null; }
  proc.on('error', () => {});   // (not installed: ENOENT, no lines)
  proc.stdout.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const cells = buf.slice(0, i).split(',').map(s => s.trim());
      buf = buf.slice(i + 1);
      if (cells.length === SMI_FIELDS.length) rows.push({ ...Object.fromEntries(SMI_FIELDS.map((k, j) => [k, cells[j]])), t: Date.now() });
    }
  });
  return { rows, stop() { try { proc.kill(); } catch {} } };
}
// ------------------------------------------------------------------ other load on the machine (validity of the timings)
// The frame times are the game's only if nothing else loads the machine: another harness run (capture.mjs's
// ps-harness-* browsers, another perf.mjs), or the owner's own programs, shares the CPU, the GPUs and the laptop's
// power budget, and its work lands in this run's frames. Landing fix 3 (2026-12-01, RTX 3050 Ti), same code:
//   - a run with eight capture browsers in its 3 minutes (92 of 167 samples) had an idle floor of 19.8 ms median and
//     three abilities at 24.8 ms p95; the next four runs, with none and the machine otherwise quiet (all CPUs 11-20 %
//     busy, this run included), had floors of 9.1-10.2 ms and passed every budget;
//   - two later runs with no capture browser but the owner at work (browser, office programs; all CPUs 26-40 % busy
//     in runs 2-3 and __cost, up to 81 %) had floors of 14-20 ms and failed both frame gates.
// So every second this watch records two things, reported per phase next to the GPU state (result.load), never gated:
//   - harness browsers: the ps-harness-* and ps-perf-* profile folders in the temp dir, a folder counting as a live
//     browser while its lockfile cannot be opened (Chrome holds it open on Windows; a folder left by a crashed run
//     has none, or a free one). The run's own profile is the check: selfSeen counts the samples where it was found
//     live, so 0 means the watch cannot see browsers on this system;
//   - how busy all CPUs were over the last second (os.cpus() times), this run's own browser included.
// The folders are looked for in the temp dir and, on Windows, also in the user's default one (%LOCALAPPDATA%\Temp):
// a run whose TEMP points elsewhere (judged round 1: C: was full, so the profiles went to another drive) still sees
// the browsers of runs that kept the default (result.load.dirs).
const WATCH_DIRS = [...new Set([os.tmpdir(), ...(process.platform === 'win32' && process.env.LOCALAPPDATA ? [path.join(process.env.LOCALAPPDATA, 'Temp')] : [])]
  .map(d => path.resolve(d)))];
function startLoadWatch(own) {
  const seen = {}, rows = [];   // rows: { t, busy (0..1), others (harness browsers besides this one) }
  let selfSeen = 0;
  const live = (dir) => {
    const lf = path.join(dir, 'lockfile');
    if (!fs.existsSync(lf)) return false;
    try { fs.closeSync(fs.openSync(lf, 'r+')); return false; } catch { return true; }
  };
  const cpuTimes = () => os.cpus().reduce((m, c) => { const T = c.times; m.idle += T.idle; m.all += T.user + T.nice + T.sys + T.idle + T.irq; return m; }, { idle: 0, all: 0 });
  let prev = cpuTimes();
  const tick = () => {
    let others = 0;
    for (const tmp of WATCH_DIRS) {
      try {
        for (const e of fs.readdirSync(tmp, { withFileTypes: true })) {
          if (!e.isDirectory() || !/^ps-(harness|perf)-[A-Za-z0-9]{6}$/.test(e.name)) continue;
          const dir = path.join(tmp, e.name);
          if (!live(dir)) continue;
          if (path.resolve(dir) === path.resolve(own)) { selfSeen++; continue; }
          others++; seen[e.name] = (seen[e.name] || 0) + 1;
        }
      } catch { /* temp dir unreadable: nothing seen there */ }
    }
    const cur = cpuTimes(), all = cur.all - prev.all;
    rows.push({ t: Date.now(), busy: all > 0 ? 1 - (cur.idle - prev.idle) / all : null, others });
    prev = cur;
  };
  const timer = setInterval(tick, 1000);
  const med = (v) => { v = v.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? +v[v.length >> 1].toFixed(2) : null; };
  const sum = (S) => ({ samples: S.length, samplesWithOthers: S.filter(r => r.others).length, cpuBusyMedian: med(S.map(r => r.busy)),
                        cpuBusyMax: S.length ? +Math.max(...S.map(r => r.busy ?? 0)).toFixed(2) : null });
  return {
    stop() { clearInterval(timer); },
    // phases: [{ name, t }] as for summariseGpu
    summary(phases = []) {
      const byPhase = [];
      for (let i = 0; i < phases.length; i++) {
        const a = phases[i].t, b = i + 1 < phases.length ? phases[i + 1].t : Infinity;
        const S = rows.filter(r => r.t >= a && r.t < b);
        if (S.length) byPhase.push({ name: phases[i].name, ...sum(S) });
      }
      return { ...sum(rows), selfSeen, others: { ...seen }, dirs: WATCH_DIRS, phases: byPhase };
    },
  };
}

// phases: [{ name, t }] (wall-clock ms at which the page entered each phase, in order), or [].
function summariseGpu(rows, phases = []) {
  const first = rows.find(r => /^P\d+$/.test(r.pstate));
  const R = first ? rows.filter(r => r.index === first.index && /^P\d+$/.test(r.pstate)) : [];
  if (!R.length) return null;
  const num = (S, k) => S.map(r => Number(r[k])).filter(Number.isFinite);
  const med = (S, k) => { const v = num(S, k).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };
  const share = (S, k) => +(S.filter(r => r[k] === 'Active').length / S.length).toFixed(2);
  const pstates = {};
  for (const r of R) pstates[r.pstate] = (pstates[r.pstate] || 0) + 1;
  for (const k in pstates) pstates[k] = +(pstates[k] / R.length).toFixed(2);
  // the same state for the samples of each phase (from its start to the next phase's start)
  const byPhase = [];
  for (let i = 0; i < phases.length; i++) {
    const a = phases[i].t, b = i + 1 < phases.length ? phases[i + 1].t : Infinity;
    const S = R.filter(r => r.t >= a && r.t < b);
    if (!S.length) continue;
    byPhase.push({ name: phases[i].name, samples: S.length, graphicsMHz: med(S, 'clocks.gr'), memoryMHz: med(S, 'clocks.mem'),
                   powerW: med(S, 'power.draw'), powerLimitW: med(S, 'enforced.power.limit'), tempMaxC: Math.max(...num(S, 'temperature.gpu')),
                   swThermal: share(S, 'clocks_event_reasons.sw_thermal_slowdown') });
  }
  return { samples: R.length, pstates, graphicsMHz: med(R, 'clocks.gr'), memoryMHz: med(R, 'clocks.mem'), memoryMaxMHz: med(R, 'clocks.max.mem'),
           powerLimitW: med(R, 'enforced.power.limit'), powerDefaultW: med(R, 'power.default_limit'), powerW: med(R, 'power.draw'),
           tempMaxC: Math.max(...num(R, 'temperature.gpu')), swPowerCap: share(R, 'clocks_event_reasons.sw_power_cap'),
           swThermal: share(R, 'clocks_event_reasons.sw_thermal_slowdown'), phases: byPhase };
}

// ------------------------------------------------------------------ game mode
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__harness = true;
  window.__fx = ${JSON.stringify({ only: null, off: null, legacy: LEGACY })};
  window.requestAnimationFrame = () => 0;
  (() => { let s = 1; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; })();
` });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?harness=1` });
if (!await waitFor(`!!(window.game && game.healthBars && game.stage && game._last !== undefined && game.assets)`)) {
  console.error('game did not initialise in 60 s', errors.join('\n')); await finish(1);
}

function pageTests(cfg) {
  const game = window.game, st = game.stage, r = st.renderer, gl = r.getContext(), px = new Uint8Array(4);
  if (typeof game.castStrike !== 'function' || !game.army) throw new Error('this page has no castStrike / army (the ability is not integrated)');
  document.getElementById('start-screen').hidden = true;
  // Post's MSAA watchdog reads wall-clock frame times and can rebuild the render targets mid-run (8.3)
  if (st.post) st.post._watchFrameRate = () => {};
  if (st.quality !== cfg.quality && game.setQuality) game.setQuality(cfg.quality);
  const out = { quality: cfg.quality, legacy: cfg.legacy, fxLoaded: game.fx ? game.fx.loaded : [], modules: game.fx ? game.fx.stats().modules : null };
  { const e = gl.getExtension('WEBGL_debug_renderer_info'); out.gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }
  const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(4); };
  const DT = 1000 / 60 + 1e-6;   // one tick per frame
  let T = performance.now(); game._last = T; game._acc = 0;
  const step = () => { T += DT; game._frame(T); };
  // waits for the GPU (a 1-pixel read), so no queued work from earlier frames lands in the next timed frame
  const sync = () => { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  // one frame, timed to the GPU: the tick, the render and the sync
  const timedStep = () => {
    const a = performance.now();
    step();
    sync();
    return performance.now() - a;
  };
  const ticks = () => Math.round(game._simTime * 60);
  const mem = () => ({ geometries: r.info.memory.geometries, textures: r.info.memory.textures });
  const sameMem = (a, b) => a.geometries === b.geometries && a.textures === b.textures;
  const dropped = () => {
    try { const s = game.fx && game.fx.stats().sprites; return s && Number.isFinite(s.droppedTotal) ? s.droppedTotal : null; }
    catch { return null; }
  };
  // sprites of the hub's PRIORITY layers (the aircraft: fighters and falling bombs) that a full batch refused,
  // since load (strikeFx.js; null if no layer reports it)
  const heldDropped = () => {
    try {
      const L = game.fx && game.fx.stats().layers; let n = null;
      for (const k in L) if (Number.isFinite(L[k].heldDropped)) n = (n || 0) + L[k].heldDropped;
      return n;
    } catch { return null; }
  };
  const army = game.army;
  // where each phase starts, in wall-clock ms (the GPU sampler's rows carry the same clock); diagnostics only
  out.phases = [];
  const phase = (name) => out.phases.push({ name, t: performance.timeOrigin + performance.now() });
  st.render();
  out.programsStart = r.info.programs.length;
  out.memoryStart = mem();

  // 0: the default view before any strike (P1), and the army's own calls (P2): with the army, then with
  // army.enabled = false (what --army none does), then with it again
  for (let i = 0; i < 3; i++) step();
  const callsArmy = r.info.render.calls;
  army.enabled = false; step(); step();
  const callsNone = r.info.render.calls;
  army.enabled = true; step(); step();
  // the GPU's sustained state first (--warm), then the frame cost of the idle scene (no strike), the floor under
  // every run's frame ms
  sync();
  phase('warm');
  const w0 = performance.now(); let warmFrames = 0;
  while (performance.now() - w0 < cfg.warm * 1000) { timedStep(); warmFrames++; }
  out.warm = { seconds: cfg.warm, frames: warmFrames };
  const idle = []; for (let i = 0; i < 120; i++) idle.push(timedStep());
  out.preStrike = { calls: callsArmy, callsNoArmy: callsNone, armyCalls: callsArmy - callsNone, callsAgain: r.info.render.calls,
                    enemies: army.alive(), idleFrameMsMedian: q(idle, 0.5), idleFrameMsP95: q(idle, 0.95) };

  // army.step + army.draw time, summed per frame (performance.now is coarse: the gate reads totals over 300 frames)
  let armyAcc = 0;
  const aStep = army.step, aDraw = army.draw;
  army.step = function (...x) { const a = performance.now(); try { return aStep.apply(this, x); } finally { armyAcc += performance.now() - a; } };
  army.draw = function (...x) { const a = performance.now(); try { return aDraw.apply(this, x); } finally { armyAcc += performance.now() - a; } };

  // A run: casts [{ x, z, at, probe }] (at: the frame before which it is cast; probe: a cast that must be refused at the
  // in-flight cap), frames until the last impact + 200 ticks. Impact ticks count from the run's first cast.
  const run = (casts) => {
    sync();
    const idleMs = []; for (let i = 0; i < 120; i++) idleMs.push(timedStep());   // the floor in the same GPU state
    const t0 = ticks(), impacts = [], rows = [], abilities = [], planned = [], refused = [], probes = [];
    const det = game._detonate;
    game._detonate = function (bomb, x, z, frac = 1) { impacts.push(ticks() - t0 + 1); return det.call(this, bomb, x, z, frac); };
    const prog0 = r.info.programs.length, mem0 = mem(), drop0 = dropped(), held0 = heldDropped(), army0 = armyAcc;
    let last = 0, army300 = null, firstLast = null;
    const maxCast = Math.max(...casts.map(c => c.at));
    try {
      for (let f = 0; f < 3000; f++) {
        for (const c of casts) {
          if (c.at !== f) continue;
          const a = game.castStrike(new THREE.Vector3(c.x, 0, c.z));
          if (c.probe) { probes.push({ at: f, refused: !a, status: document.getElementById('status').textContent }); if (!a) continue; }
          if (!a) { refused.push(f); continue; }
          abilities.push(a);
          for (const I of a.impactTicks) planned.push(f + I);
          if (firstLast === null) firstLast = f + a.impactTicks[a.impactTicks.length - 1];
          last = Math.max(last, f + a.impactTicks[a.impactTicks.length - 1]);
        }
        if (f > maxCast && f >= last + 200) break;
        const ms = timedStep();
        const fs = game.fx ? game.fx.stats() : null;
        rows.push({ tick: ticks() - t0, ms, calls: r.info.render.calls, fx: fs ? fs.ms : 0, spr: fs && fs.sprites ? fs.sprites : null,
                    layers: fs ? Object.fromEntries(Object.entries(fs.layers).map(([k, v]) => [k, v.ms])) : null });
        if (rows.length === 300) army300 = (armyAcc - army0) / 300;
      }
    } finally { game._detonate = det; }
    const all = rows.map(x => x.calls), fx = rows.map(x => x.fx), ms = rows.map(x => x.ms);
    const ps = [...planned].sort((a, b) => a - b), is = [...impacts].sort((a, b) => a - b);
    const firstImp = ps.length ? ps[0] : 0;
    // "5 live strikes": from the first ability's last impact to +90 ticks (1.5 s), every column of it is up
    const live = firstLast === null ? [] : rows.filter(x => x.tick >= firstLast && x.tick <= firstLast + 90).map(x => x.fx);
    const after = rows.filter(x => x.tick >= firstImp);
    const sprPeak = { ground: 0, volume: 0, glow: 0, spark: 0 }, layerMax = {};
    const dropTicks = [];
    for (const x of rows) {
      if (x.spr) { for (const k in sprPeak) sprPeak[k] = Math.max(sprPeak[k], x.spr[k] || 0); if (x.spr.dropped > 0) dropTicks.push(x.tick); }
      if (x.layers) for (const [k, v] of Object.entries(x.layers)) layerMax[k] = Math.max(layerMax[k] || 0, v);
    }
    const drop1 = dropped(), held1 = heldDropped();
    return { cast: abilities.length, refused, probes, impacts: is.length, planned: ps.length,
             impactsOk: is.length === ps.length && is.every((t, i) => t === ps[i]),
             impactTicks: is.length <= 10 ? is : undefined, frames: rows.length,
             peakCalls: Math.max(...all), peakCallsAfterImpact: after.length ? Math.max(...after.map(x => x.calls)) : null,
             callsAtImpactPlus1s: (rows.find(x => x.tick >= firstImp + 60) || {}).calls,
             frameMsMedian: q(ms, 0.5), frameMsP95: q(ms, 0.95), frameMsMax: q(ms, 1),
             idleBefore: { median: q(idleMs, 0.5), p95: q(idleMs, 0.95) },
             frameMsMaxTick: rows.length ? rows.reduce((b, x) => (x.ms > b.ms ? x : b)).tick : null,
             fxMsMedian: q(fx, 0.5), fxMsP95: q(fx, 0.95), fxMsMax: q(fx, 1),
             fxMsLiveMedian: q(live, 0.5), fxMsLiveP95: q(live, 0.95), fxMsLiveMax: q(live, 1),
             spritesPeak: sprPeak, layerMsMax: layerMax,
             dropped: drop0 === null || drop1 === null ? null : drop1 - drop0,
             droppedHeld: held0 === null || held1 === null ? null : held1 - held0,
             dropFrames: dropTicks.length, dropFirstTick: dropTicks.length ? dropTicks[0] : null, dropLastTick: dropTicks.length ? dropTicks[dropTicks.length - 1] : null,
             armyMs300: army300 === null ? (rows.length ? (armyAcc - army0) / rows.length : null) : army300,
             programsBefore: prog0, programsAfter: r.info.programs.length, memoryBefore: mem0, memoryAfter: mem(),
             memoryOk: sameMem(mem0, mem()),
             msSeries: ms.map(v => +v.toFixed(2)), idleSeries: idleMs.map(v => +v.toFixed(2)) };   // (per frame; diagnostics only)
  };
  // between runs: the effects fade, the scorch decals age out and the army refills (--settle, not measured). Each
  // frame is synced as a timed one is, so the GPU works the same share of the time as in the warm-up and the runs
  // (unsynced frames keep it busy without a gap).
  const settle = () => { for (let i = 0; i < cfg.settleFrames; i++) { step(); sync(); } };
  const GAP = 48;   // 800 ms between casts

  // 1: one ability at the origin (P1 calls, P3 fx ms with its 5 live strikes)
  phase('one');
  out.one = run([{ x: 0, z: 0, at: 0 }]);
  if (!cfg.skip.includes('multi')) {
    // 2: two abilities 800 ms apart (P1: calls, nothing dropped)
    settle(); phase('two'); out.two = run([{ x: 0, z: 0, at: 0 }, { x: 120, z: 0, at: GAP }]);
    // 3: three abilities 800 ms apart (P1: calls, frame p95)
    settle(); phase('three'); out.three = run([{ x: 0, z: 0, at: 0 }, { x: 120, z: 0, at: GAP }, { x: -120, z: 0, at: 2 * GAP }]);
  }
  if (!cfg.skip.includes('stress')) {
    // 4: the cap: six abilities 800 ms apart along x = -200 ... 200, and a seventh cast while all six are in flight
    // (must be refused). Not gated on calls or time: errors, compiles, P5 and the refusal are.
    settle(); phase('stress');
    const casts = [0, 1, 2, 3, 4, 5].map(i => ({ x: -200 + 80 * i, z: 0, at: i * GAP }));
    casts.push({ x: 0, z: 60, at: 5 * GAP + 1, probe: true });
    out.stress = run(casts);
  }
  army.step = aStep; army.draw = aDraw;
  const armyRuns = ['one', 'two', 'three'].map(k => out[k] && out[k].armyMs300).filter(Number.isFinite);
  out.army = { ms: q(armyRuns, 0.5), msRuns: armyRuns.map(v => +v.toFixed(4)) };

  // 5: sprite microbench on the live engine (between frames, so nothing else touches it)
  const sp = game.fx && game.fx.sprites;
  if (sp && !cfg.skip.includes('micro')) {
    phase('micro');
    const C = { VOLUME: 1, SPARK: 3 };
    const s = sp.spec(), cam = st.camera;
    const fill = (k) => {
      sp.begin(k / 60);
      for (let i = 0; i < 2048; i++) {
        const h = Math.imul(i + 1, 2654435761) >>> 0, a = (h & 1023) / 1023, b = ((h >>> 10) & 1023) / 1023, c = ((h >>> 20) & 1023) / 1023;
        s.x = (a - 0.5) * 60; s.y = 5 + b * 70; s.z = (c - 0.5) * 60 + k * 0.01; s.w = 6 + 10 * a; s.cell = 0; s.frames = 32; s.frame = (i + k * 0.2) % 32;
        s.ramp = 0; s.temp = 0.9; s.heatK = 0.7; s.cover = 0.85; s.a = 1; s.soft = 2; s.boil = 0.1; s.sortBias = (i % 7) - 3; s.pull = i % 5 === 0 ? 6 : 0;
        s.mode = 0; s.erode = 0;
        sp.put(C.VOLUME, s);
      }
      s.pull = 0; s.sortBias = 0; s.soft = 0; s.boil = 0;
      for (let i = 0; i < 952; i++) {
        const h = Math.imul(i + 7, 2246822519) >>> 0, a = (h & 1023) / 1023, b = ((h >>> 10) & 1023) / 1023, c = ((h >>> 20) & 1023) / 1023;
        s.x = (a - 0.5) * 120; s.y = b * 90; s.z = (c - 0.5) * 120; s.w = 0.8; s.h = 4; s.mode = 2; s.ax = a - 0.5; s.ay = 1; s.az = c - 0.5;
        s.cell = 93; s.frames = 1; s.frame = 0; s.ramp = 3; s.temp = 0.9; s.cover = 0;
        sp.put(C.SPARK, s);
      }
      s.h = 0; s.mode = 0;
    };
    // performance.now() is coarse in a page that is not cross-origin isolated (0.1 ms), so the costs
    // are totals over N frames: fill only, then fill + end(); end() = the difference / N.
    const N = 400;
    for (let k = 0; k < 30; k++) { fill(k); sp.end(cam); }   // JIT warm-up
    let a = performance.now();
    for (let k = 0; k < N; k++) fill(k);
    const tFill = performance.now() - a;
    a = performance.now();
    let sortSum = 0, upSum = 0;
    for (let k = 0; k < N; k++) { fill(k); sp.end(cam); }
    const tBoth = performance.now() - a;
    // the engine's own per-frame timers, averaged (each one is quantised, the mean is not far off)
    for (let k = 0; k < N; k++) { fill(k); sp.end(cam); const ss = sp.stats(); sortSum += ss.sortMs; upSum += ss.uploadMs; }
    // garbage: JS heap growth over N frames of fill + end() with nothing else allocating
    if (window.gc) window.gc();
    const heap0 = performance.memory ? performance.memory.usedJSHeapSize : null;
    for (let k = 0; k < N; k++) { fill(k); sp.end(cam); }
    const heap1 = performance.memory ? performance.memory.usedJSHeapSize : null;
    // GPU: render with the 3000 sprites vs without (upload + draw), synchronised by a 1-pixel read
    const rt = (on) => { const ms = []; for (let k = 0; k < 40; k++) { if (on) { fill(k); sp.end(cam); } else sp.clear(); const a = performance.now(); st.render(); r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - a); } return q(ms, 0.5); };
    const withS = rt(true), without = rt(false);
    // order check: one frame with no pull and no sortBias; VOLUME rows must come out far to near
    const fill0 = fill; let orderBad = -1, maxStep = 0;
    { fill0(7); const B = sp.batches && sp.batches[1];
      if (B) { for (let i = 0; i < B.n; i++) { B.pull && (B.pull[i] = 0); B.bias && (B.bias[i] = 0); } B.anyPull = false; }
      sp.end(cam);
      if (B && B.gpu) {
        const e = cam.matrixWorld.elements, d = B.gpu, S = d.length / B.cap;
        const depth = (k) => (d[k * S] - e[12]) * -e[8] + (d[k * S + 1] - e[13]) * -e[9] + (d[k * S + 2] - e[14]) * -e[10];
        let mn = Infinity, mx = -Infinity; for (let k = 0; k < B.n; k++) { const z = depth(k); mn = Math.min(mn, z); mx = Math.max(mx, z); }
        const tol = (mx - mn) / 65535 * 1.5 + 1e-4;
        for (let k = 1; k < B.n; k++) { const st = depth(k) - depth(k - 1); maxStep = Math.max(maxStep, st); if (st > tol && orderBad < 0) orderBad = k; }
      } }
    sp.clear();
    out.micro = { sprites: 3000, iterations: N, putMs: +(tFill / N).toFixed(4), endMs: +((tBoth - tFill) / N).toFixed(4),
                  sortMs: +(sortSum / N).toFixed(4), uploadMs: +(upSum / N).toFixed(4),
                  heapGrowthBytesPerFrame: heap0 === null ? null : Math.round((heap1 - heap0) / N), gcExposed: !!window.gc,
                  renderMsWithSprites: withS, renderMsWithout: without, sortOrderOk: orderBad < 0, sortOrderFirstBad: orderBad };
  }

  // 6: the sprite program must survive the quality and theme switches
  if (sp && !cfg.skip.includes('switch')) {
    phase('switch');
    const prop = () => r.properties.get(sp.material).currentProgram;   // (r128: currentProgram, programs = Map by cache key)
    const nProg = () => { const m = r.properties.get(sp.material).programs; return m ? m.size : null; };
    const p0 = prop(), n0 = r.info.programs.length;
    const q0 = st.quality, th0 = st.themeName;
    game.setQuality(q0 === 'LOW' ? 'HIGH' : 'LOW'); step();
    game.setQuality(q0); step();
    if (st.setTheme) { st.setTheme(th0 === 'grass' ? 'desert' : 'grass'); step(); st.setTheme(th0); step(); }
    const p1 = prop();
    out.switch = { spriteProgramSame: !!p0 && p0 === p1, spritePrograms: nProg(), spriteProgramUsedTimes: p1 ? p1.usedTimes : null,
                   programsBefore: n0, programsAfter: r.info.programs.length, theme: th0 };
  }
  phase('end');
  out.programsEnd = r.info.programs.length;
  out.memoryEnd = mem();
  return out;
}

let result;
gpuSampler = startGpuSampler();
const load = startLoadWatch(profile);
try { result = await evaluate(`(${pageTests.toString()})(${JSON.stringify({ quality: QUALITY, legacy: LEGACY, skip: [...SKIP], warm: WARM, settleFrames: SETTLE_FRAMES })})`); }
catch (e) { console.error('perf failed in the page:', e.message); if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n')); await finish(1); }

// 7: __cost() from tools/bench_page.js (two abilities in flight; each frame = 1 tick + render + GPU sync), after
// the same settle as the runs (the stress run's strikes and scorch marks age out first). A thrown __cost fails
// the run (8.5).
const fails = [];
if (!SKIP.has('cost')) {
  try {
    await evaluate(`(() => { const g = window.game, r = g.stage.renderer, gl = r.getContext(); let t = performance.now(); g._last = t; g._acc = 0;
      const px = new Uint8Array(4);
      for (let i = 0; i < ${SETTLE_FRAMES}; i++) { t += 1000 / 60 + 1e-6; g._frame(t); r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      return true; })()`);
    await evaluate(fs.readFileSync(path.join(ROOT, 'tools/bench_page.js'), 'utf8'));
    result.phases.push({ name: 'cost', t: Date.now() });
    result.cost = await evaluate(`__cost(${FRAMES})`);
  } catch (e) { result.cost = { error: e.message }; fails.push(`__cost threw: ${e.message}`); }
}
gpuSampler?.stop();
load.stop();
result.gpuState = gpuSampler ? summariseGpu(gpuSampler.rows, result.phases || []) : null;
result.load = load.summary(result.phases || []);
result.settle = SETTLE;
result.errors = errors; result.warnings = warnings; result.gpuOption = GPU;
result.swap = Object.fromEntries([...SWAP].map(([k, v]) => [k, path.relative(ROOT, v).replace(/\\/g, '/')]));

// ------------------------------------------------------------------ report
const HIGH = QUALITY === 'HIGH';
const P = result.preStrike, O = result.one, D2 = result.two, D3 = result.three, X6 = result.stress;
const M = result.micro, X = result.switch, K = result.cost, A = result.army;
const ARMY_CALLS = HIGH ? BUDGET.armyCalls : BUDGET.armyCallsLow;
if (P && HIGH && P.calls > BUDGET.preStrikeCalls) fails.push(`default view before a strike: calls ${P.calls} > ${BUDGET.preStrikeCalls}`);
if (P && P.armyCalls !== ARMY_CALLS) fails.push(`army calls ${P.armyCalls} (with ${P.calls}, none ${P.callsNoArmy}) != ${ARMY_CALLS}`);
if (A && A.ms !== null && A.ms > BUDGET.armyMs) fails.push(`army.step + army.draw ${A.ms} ms per frame > ${BUDGET.armyMs}`);
const abilityCalls = HIGH ? BUDGET.abilityCalls : BUDGET.abilityCallsLow;
if (O && O.peakCalls > abilityCalls) fails.push(`one ability: peak calls ${O.peakCalls} > ${abilityCalls}`);
if (O && O.fxMsLiveP95 > BUDGET.fxMs5) fails.push(`fx ms with 5 live strikes p95 ${O.fxMsLiveP95} > ${BUDGET.fxMs5}`);
if (D2 && HIGH && D2.peakCalls > BUDGET.twoAbilitiesCalls) fails.push(`two abilities: peak calls ${D2.peakCalls} > ${BUDGET.twoAbilitiesCalls}`);
if (D2 && D2.dropped !== null && D2.dropped > BUDGET.twoAbilitiesDropped) fails.push(`two abilities: ${D2.dropped} sprites dropped > ${BUDGET.twoAbilitiesDropped}`);
if (D3 && HIGH && D3.peakCalls > BUDGET.threeAbilitiesCalls) fails.push(`three abilities: peak calls ${D3.peakCalls} > ${BUDGET.threeAbilitiesCalls}`);
if (D3 && HIGH && D3.frameMsP95 > BUDGET.threeAbilitiesFrameP95) fails.push(`three abilities: frame p95 ${D3.frameMsP95} ms > ${BUDGET.threeAbilitiesFrameP95}`);
for (const [name, R] of [['one', O], ['two', D2], ['three', D3], ['stress', X6]]) {
  if (!R) continue;
  if (R.programsAfter !== R.programsBefore) fails.push(`${name}: programs changed (${R.programsBefore} -> ${R.programsAfter})`);
  if (!R.memoryOk) fails.push(`${name}: GPU memory changed (${JSON.stringify(R.memoryBefore)} -> ${JSON.stringify(R.memoryAfter)})`);
  if (!R.impactsOk) fails.push(`${name}: ${R.impacts} impacts, ${R.planned} planned (or at other ticks)`);
  if (R.refused.length) fails.push(`${name}: casts refused at frames ${R.refused.join(',')}`);
  // 7.4: drops come only from the oldest strikes, so never from the fighters and falling bombs of the newest
  // (null: no hub, as with --legacy 1, or no aircraft layer)
  if (R.droppedHeld > 0) fails.push(`${name}: ${R.droppedHeld} aircraft sprites (fighters, falling bombs) dropped`);
}
if (X6 && !(X6.probes.length && X6.probes.every(p => p.refused))) fails.push(`stress: a seventh cast with six in flight was not refused (${JSON.stringify(X6.probes)})`);
if (M && M.endMs > BUDGET.sortUpload3000) fails.push(`end() (sort + upload) for 3000 sprites ${M.endMs} ms > ${BUDGET.sortUpload3000}`);
if (M && M.sortOrderOk === false) fails.push(`VOLUME not back to front (first bad row ${M.sortOrderFirstBad})`);
if (M && M.heapGrowthBytesPerFrame > 64) fails.push(`JS heap grows ${M.heapGrowthBytesPerFrame} bytes per frame in begin/put/end`);
if (X && !X.spriteProgramSame) fails.push('sprite program changed across the quality/theme switches');
if (K && !K.error && K.compiles !== 0) fails.push(`__cost compiles ${K.compiles}`);
if (K && !K.error && HIGH && K.p95 > BUDGET.frameP95) fails.push(`__cost frame p95 ${K.p95} ms > ${BUDGET.frameP95}`);
const runLine = (R) => `peak calls ${R.peakCalls} (after impact ${R.peakCallsAfterImpact}, +1 s ${R.callsAtImpactPlus1s}); frame ms median ${R.frameMsMedian} ` +
  `p95 ${R.frameMsP95} max ${R.frameMsMax} (tick ${R.frameMsMaxTick}; idle just before: median ${R.idleBefore.median} p95 ${R.idleBefore.p95}, ` +
  `p95 over it +${(R.frameMsP95 - R.idleBefore.p95).toFixed(1)}); fx ms median ${R.fxMsMedian} p95 ${R.fxMsP95}; impacts ${R.impacts}/${R.planned}${R.impactsOk ? '' : ' (WRONG)'}; ` +
  `dropped ${R.dropped}${R.dropFrames ? ` in ${R.dropFrames} frames, ticks ${R.dropFirstTick}..${R.dropLastTick}` : ''} (aircraft ${R.droppedHeld}); programs ${R.programsBefore} -> ${R.programsAfter}; ` +
  `memory ${R.memoryOk ? 'unchanged' : 'CHANGED'}`;
console.log(`perf (${QUALITY}${LEGACY ? ', legacy' : ''}) modules ${JSON.stringify(result.modules)}`);
console.log(`  gpu (--gpu ${GPU}): ${result.gpu}`);
{ const G = result.gpuState;
  if (G && /nvidia/i.test(result.gpu || '')) console.log(`  gpu state (nvidia-smi, ${G.samples} samples): ${Object.entries(G.pstates).map(([k, v]) => `${k} ${Math.round(v * 100)} %`).join(', ')}; ` +
    `graphics ${G.graphicsMHz} MHz, memory ${G.memoryMHz} of ${G.memoryMaxMHz} MHz; power ${G.powerW} W, limit ${G.powerLimitW} W (default ${G.powerDefaultW} W); ` +
    `capped for power ${Math.round(G.swPowerCap * 100)} %, for temperature ${Math.round(G.swThermal * 100)} % of samples; max ${G.tempMaxC} C`);
  if (G && G.phases && G.phases.length && /nvidia/i.test(result.gpu || '')) console.log(`  gpu by phase (graphics / memory MHz, power W, max C): ` +
    G.phases.map(p => `${p.name} ${p.graphicsMHz}/${p.memoryMHz} ${p.powerW} ${p.tempMaxC}`).join('; ')); }
{ const L = result.load, pct = v => (v === null ? '?' : Math.round(v * 100));
  console.log(`  other harness browsers during the run: ${L.samplesWithOthers} of ${L.samples} one-second samples` +
    (L.samplesWithOthers ? ` (${Object.entries(L.others).map(([k, v]) => `${k} ${v}`).join(', ')}): THE FRAME TIMES INCLUDE THEIR LOAD` : '') +
    (L.selfSeen ? '' : '; the run\'s own browser was not seen either, so the watch is blind here') +
    (L.dirs && L.dirs.length > 1 ? ` (watched: ${L.dirs.join(', ')})` : ''));
  console.log(`  all CPUs busy (this run included), median / max % by phase: ` +
    L.phases.map(p => `${p.name} ${pct(p.cpuBusyMedian)}/${pct(p.cpuBusyMax)}${p.samplesWithOthers ? ` (+${p.samplesWithOthers} s harness)` : ''}`).join('; ')); }
console.log(`  settle between runs and before __cost: ${result.settle} s`);
if (P) console.log(`  before a strike: calls ${P.calls} (army none ${P.callsNoArmy}: the army draws ${P.armyCalls}); enemies ${P.enemies}; idle frame ms median ${P.idleFrameMsMedian} p95 ${P.idleFrameMsP95} (after ${result.warm.seconds} s warm-up, ${result.warm.frames} frames)`);
if (O) console.log(`  one ability:     ${runLine(O)}; fx ms with 5 live median ${O.fxMsLiveMedian} p95 ${O.fxMsLiveP95} max ${O.fxMsLiveMax}; sprites peak ${JSON.stringify(O.spritesPeak)}`);
if (D2) console.log(`  two abilities:   ${runLine(D2)}`);
if (D3) console.log(`  three abilities: ${runLine(D3)}`);
if (X6) console.log(`  six (the cap):   ${runLine(X6)}; seventh cast ${X6.probes.map(p => (p.refused ? `refused ("${p.status}")` : 'ACCEPTED')).join(', ')}`);
if (A) console.log(`  army:            step + draw ${A.ms} ms per frame (median of the runs' first 300 frames: ${A.msRuns.join(', ')})`);
if (M) console.log(`  3000 sprites:    end() ${M.endMs} ms/frame (engine timers: sort ${M.sortMs} + upload ${M.uploadMs}); put x3000 ${M.putMs} ms; heap growth ${M.heapGrowthBytesPerFrame} B/frame (gc ${M.gcExposed}); render ${M.renderMsWithout} -> ${M.renderMsWithSprites} ms; order ok ${M.sortOrderOk}`);
if (X) console.log(`  switches:        sprite program same ${X.spriteProgramSame} (material holds ${X.spritePrograms} program(s)); renderer programs ${X.programsBefore} -> ${X.programsAfter} (lit programs follow the shadows)`);
if (K) console.log(`  __cost(${FRAMES}):     ${K.error ? 'ERROR ' + K.error : `median ${K.median} ms, p95 ${K.p95}, max ${K.max}, peak calls ${K.peakCalls}, compiles ${K.compiles}, programs ${K.programs}, memory ${K.geometries} geometries / ${K.textures} textures, canvas ${K.canvas}; idle just before: median ${K.idleMedian} p95 ${K.idleP95}, p95 over it +${(K.p95 - K.idleP95).toFixed(1)}`}`);
if (fails.length) console.log('BUDGET FAILS:\n  ' + fails.join('\n  ')); else console.log('budgets: all pass');
if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
if (JSON_OUT) fs.writeFileSync(path.resolve(JSON_OUT), JSON.stringify(result, null, 2));
await finish(errors.length || fails.length ? 1 : 0);
