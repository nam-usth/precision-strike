// hangar.js — the fighters a player can call (pure: no THREE, no DOM, no clock; tools/test_hangar.mjs checks it).
// ============================================================================
// FIGHTERS fighters (owner's request, 2026-12-08: at most 10). A strike takes one ready fighter; that fighter is
// busy until COOLDOWN_TICKS after its sortie (5 s), or until its strike is over if that is later (the long Toss
// and Dive runs), then it is ready again. With none ready a click does nothing but say when the next one is.
// The fighter bar (2026-12-09) lets the player pick the fighter that flies next (keys 1-0): takeFighter takes
// that one if it is ready, else the lowest-numbered ready one.
//
// Hangar (plain data): { readyAt: number[], takenAt: number[] } — the tick each fighter is ready from (0: ready
// now) and the tick of its last sortie (the bar's cooldown ring runs from takenAt to readyAt).
// ============================================================================

export const FIGHTERS = 10;
export const COOLDOWN_TICKS = 300;   // 5 s at 60 ticks/s
export const CALLSIGNS = Object.freeze(['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL', 'INDIA', 'JULIET']);

export const makeHangar = (n = FIGHTERS) => ({ readyAt: new Array(n).fill(0), takenAt: new Array(n).fill(0) });

export const readyCount = (h, tick) => h.readyAt.reduce((n, t) => n + (t <= tick ? 1 : 0), 0);
export const isReady = (h, i, tick) => h.readyAt[i] <= tick;

// Ticks until the next fighter is ready (0 if one is ready now).
export const nextReady = (h, tick) => Math.max(0, Math.min(...h.readyAt) - tick);

// The fighter a strike in `tick` would take: `prefer` if it is ready, else the lowest-numbered ready one; -1 if none.
export function pickFighter(h, tick, prefer = -1) {
    if (prefer >= 0 && prefer < h.readyAt.length && h.readyAt[prefer] <= tick) return prefer;
    return h.readyAt.findIndex(t => t <= tick);
}

// Takes pickFighter(h, tick, prefer) for a strike in `tick` whose last impact is `busyTicks` after it.
// Returns its index, or -1 when none is ready (nothing changes then).
export function takeFighter(h, tick, busyTicks = 0, prefer = -1) {
    const i = pickFighter(h, tick, prefer);
    if (i < 0) return -1;
    h.readyAt[i] = tick + Math.max(COOLDOWN_TICKS, busyTicks);
    h.takenAt[i] = tick;
    return i;
}
