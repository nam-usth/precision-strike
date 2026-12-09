// Checks a capture's meta (written by capture.mjs) against the ability's timing, bomb, program, error, draw-call
// and army rules (ABILITY_SPEC 8.4, 10.2-10.5). Prints PASS / FAIL / SKIP per rule and exits 1 unless no rule fails.
//
// Usage:
//   node tools/harness/check_meta.mjs <meta.json> [--army 1]
//
// Rules (a field a rule needs that is missing or malformed is a FAIL of that rule, never a SKIP):
//   impacts   5 impacts at ticks [90, 138, 181, 212, 280] after the click (impacts[].tick, in that order), each with
//             frac 1 and miss <= 0.01 u; ability.impactTicks, if present, equals the same list
//   ages      ages from the planned t0_k: a frame labelled 0 ms has |age| < 0.05 ms (skipped when no frame is
//             labelled 0); every frame has |age - ms| <= 8.4 ms
//   fighters  with cam 'sc2': frames[].fighters <= 2 in every frame (skipped for other cameras)
//   bombs     in the frames labelled -40 and -17 ms, the lane-k bomb (k = meta.strike, 1-based; frames[].bombs
//             entries { index, px } with index the bomb's 0-based lane, px [x, y] at the capture size) is present
//             and lies within 12 px (-40) and 6 px (-17) of aimPx[k - 1]; the limits are for 1050 x 658 and scale
//             with the capture width (meta.size). Skipped when neither frame is in the sheet
//   programs  programs === programsBefore (no program compiled during the strike)
//   errors    meta.errors is empty (no page errors)
//   calls     peak frames[].calls <= 85 on HIGH, <= 60 on LOW (one ability, 10.5 P1)
//   army      only with --army 1: army.killsPerImpact = [3, 4, 6, 3, 4] and army.survivors (slot ids, or objects
//             with a slot field) = {H1, H2, R3, Q5a, Q5b, Q5c}
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const IMPACT_TICKS = [90, 138, 181, 212, 280];
export const MISS_MAX = 0.01;                   // u
export const AGE_ZERO_MAX = 0.05;               // ms, the frame labelled 0
export const AGE_LABEL_MAX = 8.4;               // ms, every frame
export const FIGHTERS_MAX = 2;
export const BOMB_PX = { '-40': 12, '-17': 6 }; // at 1050 px wide
export const CALLS_MAX = { HIGH: 85, LOW: 60 };
export const KILLS = [3, 4, 6, 3, 4];
export const SURVIVORS = ['H1', 'H2', 'Q5a', 'Q5b', 'Q5c', 'R3'];

const num = v => typeof v === 'number' && Number.isFinite(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// meta: the parsed capture meta; opts.army: true for --army 1. Returns [{ rule, status: 'PASS'|'FAIL'|'SKIP', detail }].
export function checkMeta(meta, opts = {}) {
  const out = [];
  const rule = (name, fn) => {
    try {
      const r = fn();
      out.push(r && r.skip ? { rule: name, status: 'SKIP', detail: r.skip }
        : r && r.fail && r.fail.length ? { rule: name, status: 'FAIL', detail: r.fail.join('; ') }
        : { rule: name, status: 'PASS', detail: (r && r.ok) || '' });
    } catch (e) { out.push({ rule: name, status: 'FAIL', detail: 'malformed meta: ' + e.message }); }
  };
  const frames = Array.isArray(meta.frames) ? meta.frames : null;

  rule('impacts', () => {
    const fail = [], im = meta.impacts;
    if (!Array.isArray(im)) return { fail: ['meta.impacts missing'] };
    const ticks = im.map(i => i.tick);
    if (!same(ticks, IMPACT_TICKS)) fail.push(`ticks ${JSON.stringify(ticks)}, want ${JSON.stringify(IMPACT_TICKS)}`);
    im.forEach((i, n) => {
      if (i.frac !== 1) fail.push(`impact ${n + 1} frac ${i.frac}`);
      if (!num(i.miss) || i.miss > MISS_MAX) fail.push(`impact ${n + 1} miss ${i.miss} u > ${MISS_MAX}`);
    });
    if (meta.ability && meta.ability.impactTicks !== undefined && !same(meta.ability.impactTicks, IMPACT_TICKS))
      fail.push(`ability.impactTicks ${JSON.stringify(meta.ability.impactTicks)}`);
    return { fail, ok: `ticks ${ticks.join(',')}, max miss ${Math.max(...im.map(i => i.miss))} u` };
  });

  rule('ages', () => {
    if (!frames || !frames.length) return { fail: ['no frames'] };
    const fail = [];
    let worst = 0;
    for (const f of frames) {
      if (!num(f.age)) { fail.push(`frame ${f.ms} ms: age ${f.age}`); continue; }
      const d = Math.abs(f.age - f.ms); worst = Math.max(worst, d);
      if (d > AGE_LABEL_MAX) fail.push(`frame ${f.ms} ms: age ${f.age.toFixed(3)} ms, |age - ms| ${d.toFixed(3)} > ${AGE_LABEL_MAX}`);
      if (f.ms === 0 && Math.abs(f.age) >= AGE_ZERO_MAX) fail.push(`frame 0 ms: |age| ${Math.abs(f.age)} >= ${AGE_ZERO_MAX}`);
    }
    const zero = frames.some(f => f.ms === 0);
    return { fail, ok: `max |age - ms| ${worst.toFixed(3)} ms${zero ? '' : ' (no 0 ms frame: the label-0 rule is skipped)'}` };
  });

  rule('fighters', () => {
    if (meta.cam !== 'sc2') return { skip: `cam ${meta.cam}` };
    if (!frames || !frames.length) return { fail: ['no frames'] };
    const fail = [];
    for (const f of frames) {
      if (!Number.isInteger(f.fighters)) fail.push(`frame ${f.ms} ms: fighters ${f.fighters}`);
      else if (f.fighters > FIGHTERS_MAX) fail.push(`frame ${f.ms} ms: ${f.fighters} fighters drawn > ${FIGHTERS_MAX}`);
    }
    return { fail, ok: `peak ${Math.max(...frames.map(f => f.fighters))}` };
  });

  rule('bombs', () => {
    const want = (frames || []).filter(f => String(f.ms) in BOMB_PX);
    if (!want.length) return { skip: 'no frame labelled -40 or -17 ms' };
    const k = meta.strike;
    if (!Number.isInteger(k) || k < 1 || k > 5) return { fail: [`meta.strike ${k}`] };
    const aim = Array.isArray(meta.aimPx) ? meta.aimPx[k - 1] : null;
    if (!Array.isArray(aim) || !num(aim[0]) || !num(aim[1])) return { fail: [`aimPx[${k - 1}] missing`] };
    const scale = Array.isArray(meta.size) && num(meta.size[0]) ? meta.size[0] / 1050 : 1;
    const fail = [], seen = [];
    for (const f of want) {
      const lim = BOMB_PX[String(f.ms)] * scale;
      if (!Array.isArray(f.bombs)) { fail.push(`frame ${f.ms} ms: no bombs list`); continue; }
      const d = f.bombs.filter(b => b && b.index === k - 1 && Array.isArray(b.px) && num(b.px[0]) && num(b.px[1]))
        .map(b => Math.hypot(b.px[0] - aim[0], b.px[1] - aim[1]));
      if (!d.length) { fail.push(`frame ${f.ms} ms: lane-${k} bomb absent`); continue; }
      const best = Math.min(...d);
      seen.push(`${f.ms} ms ${best.toFixed(1)} px`);
      if (best > lim) fail.push(`frame ${f.ms} ms: lane-${k} bomb ${best.toFixed(1)} px from aim ${k} > ${lim.toFixed(1)}`);
    }
    return { fail, ok: `strike ${k}: ${seen.join(', ')}` };
  });

  rule('programs', () => {
    if (!num(meta.programs) || !num(meta.programsBefore)) return { fail: [`programs ${meta.programsBefore} -> ${meta.programs}`] };
    return { fail: meta.programs === meta.programsBefore ? [] : [`programs ${meta.programsBefore} -> ${meta.programs}`],
             ok: `${meta.programsBefore} -> ${meta.programs}` };
  });

  rule('errors', () => {
    if (!Array.isArray(meta.errors)) return { fail: ['meta.errors missing'] };
    return { fail: meta.errors.length ? [`${meta.errors.length} page error(s): ${meta.errors.slice(0, 3).join(' | ')}`] : [], ok: 'none' };
  });

  rule('calls', () => {
    const lim = CALLS_MAX[meta.quality];
    if (!lim) return { fail: [`quality ${meta.quality}`] };
    if (!frames || !frames.length || !frames.every(f => num(f.calls))) return { fail: ['frames[].calls missing'] };
    const peak = Math.max(...frames.map(f => f.calls));
    return { fail: peak > lim ? [`peak calls ${peak} > ${lim} (${meta.quality})`] : [], ok: `peak ${peak} <= ${lim} (${meta.quality})` };
  });

  rule('army', () => {
    if (!opts.army) return { skip: 'no --army 1' };
    const a = meta.army;
    if (!a || typeof a !== 'object') return { fail: ['meta.army missing'] };
    const fail = [];
    if (!same(a.killsPerImpact, KILLS)) fail.push(`killsPerImpact ${JSON.stringify(a.killsPerImpact)}, want ${JSON.stringify(KILLS)}`);
    const surv = Array.isArray(a.survivors) ? a.survivors.map(s => (typeof s === 'string' ? s : s && s.slot)).sort() : null;
    if (!surv || !same(surv, SURVIVORS)) fail.push(`survivors ${JSON.stringify(surv)}, want ${JSON.stringify(SURVIVORS)}`);
    return { fail, ok: `kills ${KILLS.join(',')}, survivors ${SURVIVORS.join(',')}` };
  });
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const file = process.argv[2];
  const ai = process.argv.indexOf('--army');
  const army = ai > 0 && process.argv[ai + 1] === '1';
  if (!file || file.startsWith('--')) { console.error('usage: check_meta.mjs <meta.json> [--army 1]'); process.exit(2); }
  let meta;
  try { meta = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { console.error(`cannot read ${file}: ${e.message}`); process.exit(2); }
  const res = checkMeta(meta, { army });
  for (const r of res) console.log(`${r.status.padEnd(4)} ${r.rule.padEnd(8)} ${r.detail}`);
  const failed = res.filter(r => r.status === 'FAIL').map(r => r.rule);
  console.log(failed.length ? `FAILED: ${failed.join(', ')}` : 'all rules pass');
  process.exit(failed.length ? 1 : 0);
}
