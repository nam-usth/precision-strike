// Pasted into the page. Drives game._frame with synthetic timestamps (rAF stubbed), so
// it works with the pane hidden and measures what a display at a given rate would show.
// Every strike is the whole ability (game.castStrike, ABILITY_SPEC 8.5); there is no technique or angle.
window.__stub = () => { window.requestAnimationFrame = () => 0; };
window.__pacing = (hz, jitterMs) => {
  // Fighter 1 of an ability on its straight, level lane, from the frame after it spawns: the per-frame
  // displacement of what is DRAWN.
  __stub();
  let s = 3; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  game.settings.unlimited = true;   // (no hangar: the bench casts at will)
  const ability = game.castStrike(new THREE.Vector3(0, 0, 0));
  if (!ability) throw new Error('__pacing: castStrike refused the strike (in-flight cap)');
  let t = performance.now(); const period = 1000 / hz; game._last = t; game._acc = 0;
  let guard = 0;
  while (!ability.aircraft[0] && guard++ < 600) { t += 1000 / 60; game._frame(t); }
  const a = ability.aircraft[0];
  if (!a) throw new Error('__pacing: fighter 1 never spawned');
  const d = []; let prev = null;
  for (let i = 0; i < 90 * hz / 60; i++) {
    t += period + (R() - 0.5) * jitterMs;
    game._frame(t);
    const p = a.object.position;
    if (prev) d.push(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z));
    prev = p.clone();
  }
  const m = d.reduce((x, y) => x + y, 0) / d.length, v = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / d.length);
  const frozen = d.filter(x => x < 1e-6).length;
  return { hz, jitterMs, meanStep: +m.toFixed(3), stdStep: +v.toFixed(3), cv: +(v / m).toFixed(3), frozenFrames: frozen, frames: d.length };
};
window.__cost = (frames = 700, idleFrames = 120) => {
  // Two abilities in flight (cast 800 ms apart at (0, 0) and (120, 0)); each frame = 1 tick + full render + GPU sync.
  // First idleFrames frames of the scene with no new strike, timed the same way: the floor in the same GPU state.
  __stub();
  let s = 1; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const r = game.stage.renderer, gl = r.getContext(), px = new Uint8Array(4);
  const casts = [[0, 0, 0], [48, 120, 0]];
  let now = performance.now(); game._last = now; game._acc = 0;
  const idle = [];
  r.setRenderTarget && r.setRenderTarget(null);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let f = 0; f < idleFrames; f++) {
    now += 1000 / 60;
    const a = performance.now();
    game._frame(now);
    r.setRenderTarget && r.setRenderTarget(null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    idle.push(performance.now() - a);
  }
  const io = [...idle].sort((x, y) => x - y);
  game.settings.unlimited = true;   // (no hangar: the bench casts at will)
  const ft = []; let peak = 0, comp = 0, cast = 0;
  for (let f = 0; f < frames; f++) {
    for (const [at, x, z] of casts) {
      if (at !== f) continue;
      if (!game.castStrike(new THREE.Vector3(x, 0, z))) throw new Error(`__cost: castStrike refused the strike at frame ${f}`);
      cast++;
    }
    now += 1000 / 60;
    const a = performance.now(), p0 = r.info.programs.length;
    game._frame(now);
    r.setRenderTarget && r.setRenderTarget(null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    ft.push(performance.now() - a);
    peak = Math.max(peak, r.info.render.calls); comp += r.info.programs.length - p0;
  }
  if (cast !== casts.length) throw new Error(`__cost: ${frames} frames are too few for both casts`);
  const so = [...ft].sort((x, y) => x - y);
  return { median: +so[frames >> 1].toFixed(1), p95: +so[Math.floor(frames * .95)].toFixed(1), max: +so[frames - 1].toFixed(1), peakCalls: peak, compiles: comp,
    idleMedian: io.length ? +io[io.length >> 1].toFixed(1) : null, idleP95: io.length ? +io[Math.floor(io.length * .95)].toFixed(1) : null,
    abilities: cast, geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs.length,
    left: game.aircraft.length + game.bombs.length, canvas: [r.domElement.width, r.domElement.height] };
};
'ok';
