// Dev helpers on top of bench_page.js: step the game by hand and frame the camera on the
// action, so a look at any moment is possible with the page hidden or rAF stubbed.
// __view(k) casts the ability at the origin and steps until fighter k (1..5) exists; __a is that fighter.
window.__view = (k = 1) => {
  __stub();
  window.__t = performance.now(); game._last = __t; game._acc = 0;
  window.__go = n => { for (let i = 0; i < n; i++) { __t += 1000 / 60; game._frame(__t); } };
  const st = game.stage; window.__follow = null;
  const orig = st.updateCamera.bind(st);
  st.updateCamera = dt => {
    orig(dt);
    const f = window.__follow && window.__follow();
    if (f) { st.camera.position.set(f.eye[0], f.eye[1], f.eye[2]); st.camera.lookAt(f.at[0], f.at[1], f.at[2]); st.camera.updateMatrixWorld(); }
  };
  game.settings.unlimited = true;   // (no hangar: the bench casts at will)
  const ability = window.__ability = game.castStrike(new THREE.Vector3(0, 0, 0));
  if (!ability) throw new Error('__view: castStrike refused the strike (in-flight cap)');
  const K = Math.min(ability.count, Math.max(1, k | 0)) - 1, lane = ability.plan[K];
  let guard = 0;
  while (!ability.aircraft[K] && guard++ < 600) __go(1);
  window.__a = ability.aircraft[K];
  // ticks after the click (3.4): fighter created in W_k + 1, release at R_k, impact at I_k; now = this tick
  return { lane: K + 1, spawn: lane.spawnTick, release: lane.releaseTick, impact: lane.impactTick, now: ability.ticks };
};
// Behind and to the side of the fighter, along its lane heading (lane.dir, horizontal).
window.__chase = (dist = 70, up = 22, side = 28) => {
  window.__follow = () => {
    const o = __a.object.position, d = __a.lane.dir;
    return { eye: [o.x - d.x * dist + d.z * side, o.y + up, o.z - d.z * dist - d.x * side], at: [o.x, o.y, o.z] };
  };
};
window.__watchGround = (dist = 170, h = 60, az = 0.6) => {
  const A = __a ? __a.lane.aim : { x: 0, z: 0 };
  window.__follow = () => ({ eye: [A.x + Math.sin(az) * dist, h, A.z + Math.cos(az) * dist], at: [A.x, 18, A.z] });
};
'ok';
