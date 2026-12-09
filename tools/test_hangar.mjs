// node tools/test_hangar.mjs — the fighter hangar's rules (js/entities/hangar.js).
import { FIGHTERS, COOLDOWN_TICKS, CALLSIGNS, makeHangar, readyCount, nextReady, takeFighter, pickFighter, isReady } from '../js/entities/hangar.js';

let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };

const h = makeHangar();
ok(FIGHTERS === 10 && COOLDOWN_TICKS === 300, 'ten fighters, 5 s cooldown');
ok(readyCount(h, 0) === 10 && nextReady(h, 0) === 0, 'all ready at the start');
for (let i = 0; i < 10; i++) ok(takeFighter(h, i, 90) === i, `strike ${i} takes fighter ${i}`);
ok(takeFighter(h, 10, 90) === -1, 'the eleventh strike is refused');
ok(readyCount(h, 10) === 0, 'none ready after ten strikes');
ok(nextReady(h, 10) === COOLDOWN_TICKS - 10, `next ready in ${nextReady(h, 10)} ticks`);
ok(readyCount(h, 299) === 0 && readyCount(h, 300) === 1, 'fighter 0 is back 5 s after its sortie');
ok(takeFighter(h, 300, 90) === 0, 'and it flies again');
// a long run keeps its fighter until its strike is over
const g = makeHangar(1);
takeFighter(g, 0, 480);
ok(readyCount(g, 300) === 0 && readyCount(g, 480) === 1, 'a strike longer than the cooldown holds the fighter to its end');

// the fighter bar's pick (keys 1-0): the chosen one if ready, else the lowest ready one
const p = makeHangar();
ok(takeFighter(p, 0, 90, 6) === 6 && p.takenAt[6] === 0 && p.readyAt[6] === COOLDOWN_TICKS, 'the picked fighter flies');
ok(takeFighter(p, 1, 90, 6) === 0, 'a busy pick falls back to the lowest ready fighter');
ok(pickFighter(p, 1, 6) === 1 && pickFighter(p, COOLDOWN_TICKS, 6) === 6, 'pickFighter: fallback, then the pick when back');
ok(CALLSIGNS.length === FIGHTERS && isReady(p, 6, COOLDOWN_TICKS) && !isReady(p, 6, COOLDOWN_TICKS - 1), 'callsigns, isReady');

console.log(fails ? `${fails} failed` : 'hangar: all passed');
process.exit(fails ? 1 : 0);
