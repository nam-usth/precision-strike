// audio.js — procedural sound for the precision strike (WebAudio, no audio assets). Owner: AUDIO.
// Notes, measurements and the offline test rig: docs/sc2/audio.md.
//
// API (callers use ?.() for the optional ones; every method is a safe no-op before init() or while muted):
//   init([{ context }])  from a user gesture; builds the master chain, bakes the noise, and starts baking
//                        the impact sounds in a worker (sfx.ready resolves when they are in)
//   setMuted(m)
//   explosion(scale[, { pan }])  one bomb: crack + slap + kick + sub rumble + rumble tail + fire roar +
//                        debris; pan (-1..1, optional) places it left/right
//   whistle(durSec)      falling-bomb air rush (durSec = predicted flight time): a near-static 1.3 kHz hiss
//                        that swells at the end and stops 60 ms before the predicted impact; the jets and
//                        older blasts dip under it, so the crack lands out of a short silence
//   release()            bomb-rack clunk
//   flyby(sec[, relSec]) jet pass with a Doppler pitch drop; sec = the fighter's warp window (in -> out),
//                        relSec = its release time after warp-in (closest pass; default min(0.6, sec / 2))
//   warpIn(), warpOut()  short warp "zip" with a shimmer
//
// Determinism: this file never touches the global random generator (the game's seeded draws must not
// move when sound is on).
// Noise comes from a private mulberry32 PRNG; noise buffers and the impact sounds are baked once at init().
// Play-time calls only create a few cheap nodes. Baking the five impacts takes 1-2.6 s of CPU, so it runs in a
// Blob worker (main thread free); each variant is used as soon as it arrives, and until the first one is in,
// explosion() plays a simple live boom instead.
// Level safety: every voice feeds a bus -> compressor -> soft-clip limiter -> master gain, so a whole
// squadron (5 bombs in 3.2 s plus 5 jets) never clips.

// Five baked impacts, taken round-robin: the five bombs of a squadron (3.2 s) are five different sounds, so
// no crackle pattern repeats inside one strike. Each blast also plays at its own rate (blastRate()), so a
// variant that comes back on a later lap is never a bit-exact copy and two overlapping blasts never phase-lock.
const IMPACT_VARIANTS = 5;
const IMPACT_INLINE = 3;        // variants baked on the main thread if the worker is unavailable (keeps that hitch as before)
const IMPACT_SEC = 3.2;         // length of one baked impact (rumble tail + echoes)
// seeds 0x1b0b + k * 7919 for k = 0, 1, 2 (the original three), 6, 10: of the candidates k = 3..11, the two whose
// K-weighted level (0-2.5 s and 30-400 ms) is closest to the mean of the first three, so the five-variant set
// keeps the three-variant set's 2.0 dB level spread (k = 3, 4 would widen it to 2.3 dB; docs/sc2/audio.md section 9)
const IMPACT_SEEDS = [0x1b0b, 0x1b0b + 7919, 0x1b0b + 2 * 7919, 0x1b0b + 6 * 7919, 0x1b0b + 10 * 7919];
const RATE_SPREAD = 0.02;       // per-blast playbackRate offset, up to +-2 % (about +-34 cents)
const MASTER_VOL = 0.8;
const IMPACT_GAIN = 0.8;        // voice gain of one baked impact (peak 0.95) into the bus
const AMB_DUCK = 0.35;          // jets/whistles drop to this under a blast
const AMB_PRE = 0.2;            // ... and to this over the last WHISTLE_GAP before a predicted impact
// Before each predicted impact the rumble of earlier blasts fades to BLAST_PRE (-10.5 dB), starting BLAST_LEAD
// before it with time constant BLAST_TAU (-9 dB when the amb bus goes silent 60 ms before the impact), and stays
// there until BLAST_HOLD past the crack: each bomb's kick and sub land in a hole in the older rumble. (A 60 ms
// fade alone left bomb 4 of a squadron, 520 ms into bomb 3's rumble, only +2 dB below 150 Hz; docs/sc2/audio.md 10.)
const BLAST_PRE = 0.3;
const BLAST_LEAD = 0.2;
const BLAST_TAU = 0.05;
const BLAST_HOLD = 0.15;
const WHISTLE_GAP = 0.06;       // the whistle stops this long before the predicted impact (a short silence)
const WHISTLE_PEAK = 0.03;      // air-rush envelope peak, at the top of the swell (source RMS = a unit triangle's, 1/sqrt 3)
const WHISTLE_Q = 2.5;          // band-pass Q of the air rush: a wide band of air, not a tone
const WHISTLE_F0 = 1200, WHISTLE_F1 = 1400;   // its centre, Hz: about 1.3 kHz, drifting up 17 % (near-static)
const WHISTLE_SWELL = 0.4;      // the rush swells over the last 0.4 s of the fall only ...
const WHISTLE_SWELL_DB = 8;     // ... by this much, fastest at the end

// ------------------------------------------------------------------------------------------ DSP (also run in the worker)
// Everything from here to bakeImpactData() must be self-contained function/class declarations: the worker
// is built from their source text.
function mulberry32(a) {
    return function () {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

// RBJ biquad, transposed direct form II. type: 'lp' | 'hp' | 'bp' (0 dB peak)
class Biquad {
    constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.z1 = 0; this.z2 = 0; }
    set(type, f, q, sr) {
        const w0 = 2 * Math.PI * Math.min(Math.max(f, 1), sr * 0.45) / sr;
        const cs = Math.cos(w0), al = Math.sin(w0) / (2 * q);
        let b0, b1, b2;
        if (type === 'lp') { b1 = 1 - cs; b0 = b2 = b1 / 2; }
        else if (type === 'hp') { b1 = -(1 + cs); b0 = b2 = (1 + cs) / 2; }
        else { b0 = al; b1 = 0; b2 = -al; }
        const a0 = 1 + al;
        this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * cs / a0; this.a2 = (1 - al) / a0;
        return this;
    }
    reset() { this.z1 = this.z2 = 0; return this; }
    run(x) {
        const y = this.b0 * x + this.z1;
        this.z1 = this.b1 * x - this.a1 * y + this.z2;
        this.z2 = this.b2 * x - this.a2 * y;
        return y;
    }
}

function smooth01(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function halfCos(t, d) { return t >= d ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * t / d); }   // 0 -> 1 over d
function rmsOf(a, n) { let s = 0; for (let i = 0; i < n; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, n)) || 1; }

// slow random modulation in -1..1 (white noise through two one-pole low-passes at fc Hz)
function slowNoise(rnd, n, sr, fc) {
    const out = new Float32Array(n);
    const a = Math.exp(-2 * Math.PI * fc / sr);
    let y1 = 0, y2 = 0, pk = 1e-9;
    for (let i = -Math.round(sr / fc); i < n; i++) {   // pre-roll so the start is not a ramp from 0
        y1 = a * y1 + (1 - a) * (rnd() * 2 - 1);
        y2 = a * y2 + (1 - a) * y1;
        if (i >= 0) { out[i] = y2; const v = y2 < 0 ? -y2 : y2; if (v > pk) pk = v; }
    }
    const k = 1 / pk;
    for (let i = 0; i < n; i++) out[i] *= k;
    return out;
}

// Paul Kellet's pink noise filter
function pinkInto(rnd, out, n) {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
        const w = rnd() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
    }
}

// One bomb, as two Float32Arrays (L, R). Parts (times after impact; SPEC 1.11 numbers where it gives them):
//   crack   1.5 ms N-wave + Friedlander blast pulse + white noise through a 1.2 kHz high-pass (2.5 ms attack,
//           ~80 ms decay) + a 2.5 kHz sizzle: the supersonic crack, the loudest instant
//   kick    sine 120 -> 42 Hz in 0.15 s: the chest punch
//   slap    noise through a 480 Hz band-pass (300-700 Hz), 15 ms attack, 350 ms decay, saturated
//   roar    pink noise through a low-pass sweeping 2.6 kHz -> 320 Hz, saturated: the fire column's whoomph (~1.5 s)
//   sub     sine 52 -> 26 Hz over 0.9 s, gone by 1.9 s, slowly "rolling" amplitude
//   (sub and tail are saturated together, so small speakers still get the rumble's harmonics)
//   tail    brown noise through a low-pass sweeping 120 -> 40 Hz over 2 s, rolling, gone by 2.85 s
//   debris  25-40 clicks (2-4 ms bursts, 2-5 kHz) from 0.25 to 1.4 s, denser early; rock chips falling
//           back at 1.7-2.4 s (CORE's debris timing); a grit hiss
//   echo    early reflections (43-420 ms, darker each time) + a small feedback-delay reverb, stereo
function bakeImpactData(sr, seed, sec) {
    const rnd = mulberry32(seed);
    const N = Math.ceil(sec * sr);
    const at = s => Math.min(N, Math.max(0, Math.round(s * sr)));
    const dry = new Float32Array(N), send = new Float32Array(N);
    const L = new Float32Array(N), R = new Float32Array(N);
    const tmp = new Float32Array(N), tmp2 = new Float32Array(at(0.1)), low = new Float32Array(N);
    const f1 = new Biquad(), f2 = new Biquad(), f3 = new Biquad();

    // ---- crack
    {
        const n = at(0.09), ts = 0.0035, b = 1.2, rise = 0.0002;
        f1.set('hp', 1200, 0.707, sr); f2.set('hp', 1200, 0.707, sr); f3.set('hp', 2500, 0.707, sr);
        for (let i = 0; i < n; i++) { const w = rnd() * 2 - 1; tmp[i] = f2.run(f1.run(w)); tmp2[i] = f3.run(w); }
        const kn = 1 / (3 * rmsOf(tmp, n)), ks = 1 / (3 * rmsOf(tmp2, n));
        for (let i = 0; i < n; i++) {
            const t = i / sr;
            const noise = tmp[i] * kn * Math.min(1, t / 0.0025) * Math.exp(-Math.max(0, t - 0.0025) / 0.014);
            const sizzle = tmp2[i] * ks * Math.min(1, t / 0.0003) * Math.exp(-t / 0.003);
            const nw = t < 0.0015 ? 1 - 2 * t / 0.0015 : 0;   // a 1.5 ms N-wave: two shock edges, the 'crack'
            const blast = halfCos(t, rise) * (1 - t / ts) * Math.exp(-b * t / ts) * (1 - smooth01(0.05, 0.09, t));
            const y = Math.tanh(1.3 * (0.8 * blast + 1.1 * noise + 0.9 * sizzle + 0.7 * nw)) / Math.tanh(1.3);
            dry[i] += y; send[i] += 0.45 * y;
        }
    }
    // ---- kick
    {
        const n = at(0.7), d1 = Math.exp(-1 / (0.045 * sr)), d2 = Math.exp(-1 / (0.08 * sr));
        let ph = 0, sw = 1, env = 1;
        for (let i = 0; i < n; i++) {
            ph += 2 * Math.PI * (42 + 78 * sw) / sr; sw *= d1; env *= d2;
            const y = 0.75 * Math.sin(ph) * Math.min(1, i / (0.001 * sr)) * env;
            dry[i] += y; send[i] += 0.2 * y;
        }
    }
    // ---- slap
    {
        const n = at(1.0), a = at(0.015), d = Math.exp(-1 / (0.09 * sr));
        f1.reset().set('bp', 480, 0.9, sr);
        for (let i = 0; i < n; i++) tmp[i] = f1.run(rnd() * 2 - 1);
        const k = 1 / (3 * rmsOf(tmp, n)), th = 1 / Math.tanh(2.2);
        let env = 1;
        for (let i = 0; i < n; i++) {
            let e;
            if (i < a) e = halfCos(i, a); else { e = env; env *= d; }
            const y = 0.6 * Math.tanh(2.2 * tmp[i] * k * e) * th;
            dry[i] += y; send[i] += 0.8 * y;
        }
    }
    // ---- fire roar
    {
        const n = at(2.0), m = slowNoise(rnd, n, sr, 12), a = at(0.025), d = Math.exp(-1 / (0.45 * sr));
        pinkInto(rnd, tmp, n);
        f1.reset(); f2.reset(); f3.reset().set('hp', 90, 0.7, sr);
        for (let i = 0; i < n; i++) {
            if ((i & 63) === 0) {
                const fc = 2600 * Math.pow(320 / 2600, Math.min(i / sr, 1.4) / 1.4);
                f1.set('lp', fc, 0.6, sr); f2.set('lp', fc, 0.6, sr);
            }
            tmp[i] = f3.run(f2.run(f1.run(tmp[i])));
        }
        const k = 1 / (3 * rmsOf(tmp, at(0.5))), f0 = at(1.7), f9 = at(2.0), th = 1 / Math.tanh(1.5);
        let env = 1;
        for (let i = 0; i < n; i++) {
            const e = (i < a ? halfCos(i, a) : env) * (i < f0 ? 1 : 1 - smooth01(f0, f9, i));
            env *= d;
            const y = 0.75 * Math.tanh(1.5 * tmp[i] * k * e * (1 + 0.3 * m[i])) * th;
            dry[i] += y; send[i] += 0.6 * y;
        }
    }
    // ---- sub rumble
    {
        const T = 1.9, n = at(T), m = slowNoise(rnd, n, sr, 5), r = Math.pow(0.5, 1 / (0.9 * sr)), dk = Math.exp(-1 / (0.25 * sr));
        let ph = 0, f = 52, hit = 1;
        for (let i = 0; i < n; i++) {
            ph += 2 * Math.PI * f / sr;
            if (i < 0.9 * sr) f *= r;
            const u = 1 - i / n;
            low[i] += 0.42 * Math.sin(ph) * Math.min(1, i / (0.008 * sr)) * u * Math.sqrt(u) * (0.55 + 0.45 * hit) * (1 + 0.3 * m[i]);
            hit *= dk;
        }
    }
    // ---- rumble tail
    {
        const n = at(2.9), m = slowNoise(rnd, n, sr, 6), a = at(0.04), d = Math.exp(-1 / (1.5 * sr));
        let br = 0;
        f1.reset();
        for (let i = 0; i < n; i++) {
            if ((i & 63) === 0) f1.set('lp', 120 * Math.pow(40 / 120, Math.min(i / sr, 2) / 2), 0.8, sr);
            br = 0.996 * br + 0.05 * (rnd() * 2 - 1);
            tmp[i] = f1.run(br);
        }
        const k = 1 / (3 * rmsOf(tmp, at(1.5))), f0 = at(1.9), f9 = at(2.85);
        let env = 1;
        for (let i = 0; i < n; i++) {
            const e = (i < a ? halfCos(i, a) : 1) * env * (i < f0 ? 1 : 1 - smooth01(f0, f9, i));
            env *= d;
            low[i] += 0.4 * tmp[i] * k * e * (1 + 0.45 * m[i]);
        }
        // the low bus is saturated as one: harmonics (80-360 Hz) carry the rumble on small speakers
        for (let i = 0; i < n; i++) { const y = 0.5 * Math.tanh(2.2 * low[i]); dry[i] += y; send[i] += 0.08 * y; }
    }
    // ---- debris: crackle, rocks falling back, grit hiss (stereo, straight into L/R)
    const burst = (t0, len, gain, pan, gen) => {
        const i0 = at(t0), gl = Math.sqrt(0.5 * (1 - pan)), gr = Math.sqrt(0.5 * (1 + pan));
        const nb = Math.min(len, N - i0);
        let pk = 1e-9;
        for (let j = 0; j < nb; j++) { const v = gen(j / sr); tmp[j] = v; if (Math.abs(v) > pk) pk = Math.abs(v); }
        const k = gain / pk;
        for (let j = 0; j < nb; j++) { const y = tmp[j] * k; L[i0 + j] += y * gl; R[i0 + j] += y * gr; send[i0 + j] += 0.3 * y; }
    };
    {
        const nc = 25 + Math.floor(rnd() * 16), len = at(0.012);
        for (let c = 0; c < nc; c++) {
            const t = 0.25 + 1.15 * Math.pow(rnd(), 1.8);
            const dur = 0.002 + 0.002 * rnd();
            const a = 0.26 * (0.45 + 0.55 * rnd()) * (1 - 0.6 * (t - 0.25) / 1.15);
            f1.reset().set('bp', 2000 + 3000 * rnd(), 2.5, sr);
            burst(t, len, a, rnd() * 1.6 - 0.8, s => f1.run((rnd() * 2 - 1) * (s < dur ? Math.exp(-s / (0.4 * dur)) : 0)));
        }
        const nr = 7 + Math.floor(rnd() * 5);
        for (let r = 0; r < nr; r++) {
            const t = 1.7 + 0.7 * rnd(), f = 140 + 180 * rnd(), a = 0.035 + 0.03 * rnd();
            f1.reset().set('lp', 600, 0.7, sr);
            burst(t, at(0.12), a, rnd() * 1.6 - 0.8,
                s => Math.sin(2 * Math.PI * f * s) * Math.exp(-s / 0.025) + 0.6 * f1.run((rnd() * 2 - 1) * (s < 0.005 ? 1 : 0)));
        }
        f1.reset().set('hp', 3000, 0.7, sr); f2.reset().set('hp', 3000, 0.7, sr);
        const n = at(1.8);
        for (let i = 0; i < n; i++) {
            const t = i / sr;
            const env = 0.03 * smooth01(0.1, 0.3, t) * (1 - smooth01(0.6, 1.8, t));
            L[i] += env * f1.run(rnd() * 2 - 1); R[i] += env * f2.run(rnd() * 2 - 1);
        }
    }
    // ---- echoes: early reflections (each darker) + a feedback-delay network tail
    {
        const wet = 0.38;
        const taps = [[0.043, 0.057, 0.50, 3500], [0.097, 0.112, 0.38, 2800], [0.171, 0.193, 0.28, 2100],
                      [0.262, 0.287, 0.20, 1500], [0.389, 0.421, 0.13, 1000]];
        for (const [tl, tr, g, fc] of taps) {
            const a = Math.exp(-2 * Math.PI * fc / sr), dl = at(tl), dr = at(tr), v = wet * g * (1 - a);
            let y = 0;
            for (let i = 0; i < N; i++) {
                y = a * y + send[i];
                const s = v * y;
                if (i + dl < N) L[i + dl] += s;
                if (i + dr < N) R[i + dr] += s;
            }
        }
        const RT60 = 1.8, pre = at(0.025);
        const n0 = Math.round(0.0531 * sr), n1 = Math.round(0.0677 * sr), n2 = Math.round(0.0749 * sr), n3 = Math.round(0.0863 * sr);
        const g0 = Math.pow(10, -3 * n0 / sr / RT60), g1 = Math.pow(10, -3 * n1 / sr / RT60);
        const g2 = Math.pow(10, -3 * n2 / sr / RT60), g3 = Math.pow(10, -3 * n3 / sr / RT60);
        const B0 = new Float32Array(n0), B1 = new Float32Array(n1), B2 = new Float32Array(n2), B3 = new Float32Array(n3);
        const ad = Math.exp(-2 * Math.PI * 4000 / sr), bd = 1 - ad;
        let i0 = 0, i1 = 0, i2 = 0, i3 = 0, d0 = 0, d1 = 0, d2 = 0, d3 = 0;
        for (let n = 0; n < N; n++) {
            const x = n >= pre ? send[n - pre] * 0.35 : 0;
            const o0 = B0[i0], o1 = B1[i1], o2 = B2[i2], o3 = B3[i3];
            d0 = bd * o0 + ad * d0; d1 = bd * o1 + ad * d1; d2 = bd * o2 + ad * d2; d3 = bd * o3 + ad * d3;
            B0[i0] = x + g0 * 0.5 * (d0 + d1 + d2 + d3); B1[i1] = x + g1 * 0.5 * (d0 - d1 + d2 - d3);
            B2[i2] = x + g2 * 0.5 * (d0 + d1 - d2 - d3); B3[i3] = x + g3 * 0.5 * (d0 - d1 - d2 + d3);
            if (++i0 === n0) i0 = 0; if (++i1 === n1) i1 = 0; if (++i2 === n2) i2 = 0; if (++i3 === n3) i3 = 0;
            L[n] += wet * (o0 + o2); R[n] += wet * (o1 + o3);
        }
    }
    // ---- mix, remove DC and infrasound, fade the very end, normalise the peak to 0.95
    f1.reset().set('hp', 18, 0.7, sr); f2.reset().set('hp', 18, 0.7, sr);
    const fade0 = at(sec - 0.5);
    let pk = 1e-9;
    for (let i = 0; i < N; i++) {
        const w = i < fade0 ? 1 : 1 - smooth01(fade0, N, i);
        const l = f1.run(dry[i] + L[i]) * w, r = f2.run(dry[i] + R[i]) * w;
        L[i] = l; R[i] = r;
        const al = l < 0 ? -l : l, ar = r < 0 ? -r : r;
        if (al > pk) pk = al; if (ar > pk) pk = ar;
    }
    const k = 0.95 / pk;
    for (let i = 0; i < N; i++) { L[i] *= k; R[i] *= k; }
    return { L, R };
}

const WORKER_SRC = [mulberry32, Biquad, smooth01, halfCos, rmsOf, slowNoise, pinkInto, bakeImpactData]
    .map(f => f.toString()).join('\n') + `
onmessage = (e) => {
    const { sr, seeds, sec } = e.data;
    for (const seed of seeds) {
        const r = bakeImpactData(sr, seed, sec);
        postMessage({ seed, L: r.L, R: r.R }, [r.L.buffer, r.R.buffer]);
    }
};`;

// a loopable noise buffer (the loop seam is cross-faded), 'white' or 'pink'
function bakeNoise(ac, rnd, sec, kind) {
    const sr = ac.sampleRate, n = Math.round(sec * sr), F = Math.round(0.05 * sr);
    const x = new Float32Array(n + F);
    if (kind === 'pink') pinkInto(rnd, x, n + F);
    else for (let i = 0; i < n + F; i++) x[i] = rnd() * 2 - 1;
    const buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0);
    d.set(x.subarray(0, n));
    for (let i = 0; i < F; i++) {   // equal-power cross-fade: the end runs on into the start
        const w = (i + 0.5) / F;
        d[i] = x[i] * Math.sin(0.5 * Math.PI * w) + x[n + i] * Math.cos(0.5 * Math.PI * w);
    }
    let pk = 1e-9; for (let i = 0; i < n; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; }
    const k = 1 / pk; for (let i = 0; i < n; i++) d[i] *= k;
    return buf;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);   // init timing stats only

// playbackRate factor of the n-th blast (0, 1, 2, ...): 1 +- RATE_SPREAD, a pure function of n. The five blasts
// of one round-robin lap get five evenly spaced offsets (0, +0.8, +1.6, -1.6, -0.8 %); every later lap shifts
// them by (sqrt 5 - 1) / 4 of the range (irrational: no lap ever repeats an earlier one). A variant that comes
// back is at least 1.2 % from the rate of its last use, and any six blasts in a row are at least 0.36 % apart.
// (Keyed on the blast counter rather than _voice, which whistles, warps and fly-bys also advance.)
function blastRate(n) {
    const lap = Math.floor(n / IMPACT_VARIANTS), u = 0.5 + (n - lap * IMPACT_VARIANTS) / IMPACT_VARIANTS + 0.3090169944 * lap;
    return 1 + RATE_SPREAD * (2 * (u - Math.floor(u)) - 1);
}

// ------------------------------------------------------------------------------------------ SoundFX
export class SoundFX {
    constructor() {
        this.ctx = null;
        this.master = null;     // master volume (mute), last node before the destination
        this.muted = false;
        this._bus = null;       // everything sums here, then compressor -> soft clipper -> master
        this._amb = null;       // jets and whistles: ducked under each explosion
        this._noiseBuf = null;  // white, 1 s, loopable
        this._pinkBuf = null;   // pink, 1 s, loopable
        this._impacts = [];     // baked impact variants (filled by the worker)
        this._impactN = 0;
        this._blasts = [];      // live impact voices { g, t0, base }: each new blast dips the older ones
        this._voice = 0;        // counter for per-call noise offsets (decorrelates overlapping voices)
        this._whistles = 0;
        this._noiseRms = 0.577; // RMS of _noiseBuf (measured at init)
        this._dips = [];        // pending pre-impact dips { a (amb bus dip start), aB (older blasts' fade start), tImp (predicted impact) }
        this._ambUpAt = 0;      // time of the last scheduled "amb back to 1"
        this._offline = false;
        this.ready = Promise.resolve(false);
        this.stats = { initMs: 0, bakeMs: 0, baked: 0, worker: false };
    }

    // Must be called from a user gesture (start button / first click). opts.context: an existing
    // (Offline)AudioContext to render into (the offline test rig uses it).
    init(opts = {}) {
        if (this.ctx) { if (this.ctx.state === 'suspended' && this.ctx.resume && !opts.context) this.ctx.resume(); return; }
        let ac = opts.context || null;
        if (!ac) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            ac = new AC();
        }
        const t0 = now();

        // master chain: bus -> compressor -> soft-clip limiter -> master volume -> out. (A second
        // DynamicsCompressor as a brick-wall limiter was tried: it doubled the latency to 12.7 ms, pushed the
        // crack under the body's peak and flattened each new bomb; the clipper alone keeps 10 bombs in 1 s
        // at -2.3 dBFS and can never exceed 0.98 * MASTER_VOL.)
        const bus = ac.createGain();
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 3;
        comp.attack.value = 0.015; comp.release.value = 0.15;
        const clip = ac.createWaveShaper();
        const C = 2048, curve = new Float32Array(C);
        for (let i = 0; i < C; i++) {   // linear to 0.8, then a tanh knee into 0.98
            const x = i / (C - 1) * 2 - 1, a = Math.abs(x);
            curve[i] = Math.sign(x) * (a <= 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18));
        }
        clip.curve = curve; clip.oversample = '2x';
        const master = ac.createGain();
        master.gain.value = this.muted ? 0 : MASTER_VOL;
        const amb = ac.createGain();
        amb.connect(bus);
        bus.connect(comp); comp.connect(clip); clip.connect(master); master.connect(ac.destination);

        const rnd = mulberry32(0x5eed0a0d);
        this._noiseBuf = bakeNoise(ac, rnd, 1, 'white');
        this._pinkBuf = bakeNoise(ac, rnd, 1, 'pink');
        { const d = this._noiseBuf.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; this._noiseRms = Math.sqrt(s / d.length) || 0.577; }

        this._offline = typeof OfflineAudioContext !== 'undefined' && ac instanceof OfflineAudioContext;
        this.ctx = ac; this.master = master; this._bus = bus; this._amb = amb;
        this._comp = comp; this._clip = clip;
        this.ready = this._bakeImpacts(ac);
        this.stats.initMs = now() - t0;
    }

    // Bake the impact variants in a Blob worker (each one is playable as soon as it arrives); on any failure
    // bake up to IMPACT_INLINE of them here instead.
    _bakeImpacts(ac) {
        const sr = ac.sampleRate, t0 = now();
        const add = (L, R) => {
            const b = ac.createBuffer(2, L.length, sr);
            b.getChannelData(0).set(L); b.getChannelData(1).set(R);
            this._impacts.push(b);
            this.stats.baked = this._impacts.length;
            this.stats.bakeMs = now() - t0;
        };
        const inline = () => {
            for (let i = this._impacts.length; i < Math.min(IMPACT_INLINE, IMPACT_VARIANTS); i++) { const r = bakeImpactData(sr, IMPACT_SEEDS[i], IMPACT_SEC); add(r.L, r.R); }
            return true;
        };
        if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
            return Promise.resolve(inline());
        }
        return new Promise((resolve) => {
            let url = null, w = null;
            const done = (fallback) => {
                if (w) { w.terminate(); w = null; }
                if (url) { URL.revokeObjectURL(url); url = null; }
                resolve(fallback ? inline() : true);
            };
            try {
                url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
                w = new Worker(url);
                this.stats.worker = true;
                w.onmessage = (e) => { add(e.data.L, e.data.R); if (this._impacts.length >= IMPACT_VARIANTS) done(false); };
                w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); this.stats.worker = false; done(true); };
                w.postMessage({ sr, seeds: IMPACT_SEEDS.slice(0, IMPACT_VARIANTS), sec: IMPACT_SEC });
            } catch (err) { this.stats.worker = false; done(true); }
        });
    }

    setMuted(m) {
        this.muted = !!m;
        if (this.master) this.master.gain.value = this.muted ? 0 : MASTER_VOL;
    }

    // A realtime context must be running: a suspended one (no user gesture yet) has a frozen clock, so
    // every call would queue at the same instant and all of them would fire together on resume.
    _live() { return !!(this.ctx && this._bus && !this.muted && (this._offline || this.ctx.state === 'running')); }

    // One bomb. scale ~0.9-1.2 (a little louder and lower for bigger ones; every strike sounds alike).
    // opts.pan: optional stereo position -1 (left) .. 1 (right), e.g. from the impact's screen x.
    explosion(scale = 1, opts) {
        if (!this._live()) return;
        const ac = this.ctx, t = ac.currentTime;
        const s = Math.min(Math.max(Number(scale) || 1, 0.6), 1.5);
        // this blast consumes the pre-impact dip its whistle scheduled (the nearest predicted impact within 0.4 s)
        this._ambCheck(t);
        let mine = -1, best = 0.4;
        this._dips.forEach((p, i) => { const e = Math.abs(p.tImp - t); if (e < best) { best = e; mine = i; } });
        const dipped = mine >= 0 || this._dips.some(p => t >= p.a - 0.005 && t <= p.tImp + 0.05);
        if (mine >= 0) this._dips.splice(mine, 1);
        if (this._impacts.length) {
            // variant n mod 5 (round-robin), at its own deterministic rate: bigger bombs a little lower, plus
            // the blast's +-2 % offset (no two overlapping blasts share a rate, no reused variant is a copy)
            const n = this._impactN++, rate = Math.pow(s, -0.15) * blastRate(n), end = t + IMPACT_SEC / rate;
            const src = ac.createBufferSource();
            src.buffer = this._impacts[n % this._impacts.length];
            src.playbackRate.value = rate;
            const g = ac.createGain(), base = IMPACT_GAIN * (0.9 + 0.1 * Math.min(s, 1.2));
            g.gain.setValueAtTime(base, t);
            src.connect(g);
            const pan = opts && Number.isFinite(opts.pan) ? Math.max(-1, Math.min(1, opts.pan)) : 0;
            if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this._bus); }
            else g.connect(this._bus);
            src.start(t);
            // the new blast masks the older ones: they stay at BLAST_PRE (-10.5 dB; the fade before this impact
            // already took them there) until BLAST_HOLD past the crack, then come back to -2 dB. The new bomb's kick
            // and sub land in a hole in the older rumble, so a squadron stays articulated: every bomb is its own
            // punch, even one that lands half a second into the previous bomb's rumble.
            this._blasts = this._blasts.filter(b => t < b.end);
            for (const b of this._blasts) {
                const hold = b.base * BLAST_PRE;
                b.base *= 0.8;
                b.g.gain.cancelScheduledValues(t);   // its pending recovery / pre-ducks are re-planned below
                b.g.gain.setTargetAtTime(hold, t, 0.008);
                b.upAt = t + BLAST_HOLD;
            }
            const v = { g, t0: t, base, end, upAt: 0 };
            this._blasts.push(v);
            for (const b of this._blasts) this._planBlast(b, t);   // bombs still falling: their pre-ducks
        } else this._liveBoom(t);
        // duck the jets and whistles under the blast, then let them back over ~0.5 s; while this bomb's dip
        // or another bomb's is active the duck stays at the dip's level instead of lifting the bus
        const d = this._amb.gain, up = t + 0.09;
        d.setTargetAtTime(dipped ? AMB_PRE : AMB_DUCK, t, 0.004);
        // do not lift the bus inside another bomb's pre-impact silence: that bomb's own blast lets it back
        if (!this._dips.some(p => up >= p.a - 0.005 && up <= p.tImp + 0.05)) {
            d.setTargetAtTime(1, up, 0.35);
            this._ambUpAt = Math.max(this._ambUpAt, up);
        }
    }

    // Pre-impact silence: over the last WHISTLE_GAP before the predicted impact tImp the amb bus (jets,
    // whistles, warps) drops to AMB_PRE; from BLAST_LEAD before it the rumble of earlier blasts fades to
    // BLAST_PRE of its level. The bomb's own explosion() lets both back (the bus at once, older blasts
    // BLAST_HOLD after the crack).
    _preImpactDip(tImp) {
        const t = this.ctx.currentTime, a = tImp - WHISTLE_GAP, aB = Math.max(t, tImp - BLAST_LEAD);
        if (a <= t) return;
        this._amb.gain.setTargetAtTime(AMB_PRE, a, 0.015);
        this._dips.push({ a, aB, tImp });
        for (const b of this._blasts) {
            if (aB >= b.end) continue;
            if (b.upAt >= aB) { b.g.gain.cancelScheduledValues(aB); this._planBlast(b, aB - 1e-6); }   // still held: stay down
            else this._preDuck(b, aB);
        }
    }
    _preDuck(b, at) { b.g.gain.setTargetAtTime(b.base * BLAST_PRE, at, BLAST_TAU); }
    // A blast voice's gain after `from`: back to its base at b.upAt (the end of its hold) unless the fade
    // before a pending impact has begun by then (that bomb's blast re-plans it), and down to BLAST_PRE
    // before every pending impact whose fade starts after `from`.
    _planBlast(b, from) {
        if (b.upAt > from && !this._dips.some(p => p.aB <= b.upAt)) b.g.gain.setTargetAtTime(b.base, b.upAt, 0.3);
        for (const p of this._dips) if (p.aB > from && p.aB < b.end) this._preDuck(b, p.aB);
    }

    // Where a short amb sound starting now (at most len s) must stop to keep a pre-impact silence clean:
    // -1 = it starts inside one (do not play it), else the start of the next silence, or Infinity.
    _gapCut(t, len) {
        if (this._dips.some(p => t >= p.a - 0.01 && t < p.tImp + 0.02)) return -1;
        return this._dips.reduce((m, p) => (p.a > t && p.a < t + len && p.a < m ? p.a : m), Infinity);
    }

    // A dip whose bomb never exploded (strike cancelled, game reset) would leave the amb bus low: drop
    // stale dips and, if nothing has let the bus back since, let it back now. Every amb user calls this
    // before it starts, so a stuck bus is never heard by a new sound. The stale dip also faded the blasts
    // still ringing (or kept one from coming back after its hold): re-plan them without it.
    _ambCheck(t) {
        if (!this._dips.length) return;
        let lowAt = -1;
        this._dips = this._dips.filter(p => { if (p.tImp + 0.4 < t) { lowAt = Math.max(lowAt, p.a); return false; } return true; });
        if (lowAt < 0) return;
        if (this._ambUpAt < lowAt && !this._dips.some(p => t >= p.a - 0.005)) {
            this._amb.gain.setTargetAtTime(1, t, 0.03);
            this._ambUpAt = t;
        }
        for (const b of this._blasts) if (t < b.end) { b.g.gain.cancelScheduledValues(t); b.upAt = Math.max(b.upAt, t); this._planBlast(b, t - 1e-6); }
    }

    // stand-in until the worker has delivered the first baked impact: crack + noise body + sub thump
    _liveBoom(t) {
        const ac = this.ctx;
        const src = ac.createBufferSource();
        src.buffer = this._noiseBuf;
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass'; lp.Q.value = 0.7;
        lp.frequency.setValueAtTime(6000, t);
        lp.frequency.exponentialRampToValueAtTime(400, t + 0.08);
        lp.frequency.exponentialRampToValueAtTime(60, t + 1.6);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.6, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        src.connect(lp); lp.connect(g); g.connect(this._bus);
        src.start(t, (this._voice++ * 0.173) % 0.3); src.stop(t + 1.7);
        const osc = ac.createOscillator();
        osc.frequency.setValueAtTime(70, t);
        osc.frequency.exponentialRampToValueAtTime(28, t + 0.9);
        const og = ac.createGain();
        og.gain.setValueAtTime(0.0001, t);
        og.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
        osc.connect(og); og.connect(this._bus);
        osc.start(t); osc.stop(t + 1.35);
    }

    // Falling-bomb air rush. durSec = predicted flight time (impact at now + durSec).
    // Not the cartoon descending whistle: white noise through a wide band-pass (Q 2.5) centred near 1.3 kHz
    // that drifts up only 17 % (1.2 -> 1.4 kHz) over the fall, level-compensated, no tone, no vibrato. It
    // holds a steady hiss, then swells +8 dB over the last 0.4 s (fastest at the very end: the bomb closing
    // in), peaks at WHISTLE_PEAK (source RMS = the unit triangle's of round 1) and stops WHISTLE_GAP before
    // the predicted impact, where the amb bus (jets, warps) also dips to AMB_PRE and older blasts to
    // BLAST_PRE: the crack lands out of a short silence (in the game the crack comes ~14 ms after the
    // prediction, so the gap is ~75 ms). At most 4 s long, always locked to the impact.
    whistle(durSec) {
        if (!this._live()) return;
        const ac = this.ctx, t = ac.currentTime;
        const tof = Number(durSec);
        if (!(tof > 0) || !Number.isFinite(tof)) return;
        const tImp = t + Math.min(tof, 30), tEnd = tImp - WHISTLE_GAP, t1 = Math.max(t, tEnd - 4), len = tEnd - t1;
        this._ambCheck(t);
        this._preImpactDip(tImp);
        if (len < 0.08 || this._whistles >= 5) return;
        this._whistles++;
        const fc = ac.createBiquadFilter();
        fc.type = 'bandpass'; fc.Q.value = WHISTLE_Q;
        fc.frequency.setValueAtTime(WHISTLE_F0, t1);
        fc.frequency.exponentialRampToValueAtTime(WHISTLE_F1, tEnd);
        // band-passed white noise has RMS sigma * sqrt(pi f / (Q sr)) (noise bandwidth (pi/2) f/Q): scale
        // it to RMS 1/sqrt(3) at every f; the gain follows f^-1/2, an exponential ramp like the sweep itself
        const k = f => 1 / (Math.sqrt(3) * this._noiseRms * Math.sqrt(Math.PI * f / (WHISTLE_Q * ac.sampleRate)));
        const mk = ac.createGain();
        mk.gain.setValueAtTime(k(WHISTLE_F0), t1);
        mk.gain.exponentialRampToValueAtTime(k(WHISTLE_F1), tEnd);
        const src = ac.createBufferSource();
        src.buffer = this._noiseBuf; src.loop = true;
        // envelope: fade in to the steady level (-8 dB), hold, swell to the peak over the last WHISTLE_SWELL
        // (the dB rise follows u^2, so most of it comes in the last ~0.15 s), 12 ms linear fade-out at tEnd
        const env = ac.createGain(), P = WHISTLE_PEAK, lo = P * Math.pow(10, -WHISTLE_SWELL_DB / 20);
        const att = Math.min(0.15, 0.3 * len), tS = Math.max(t1 + att + 0.002, tEnd - WHISTLE_SWELL), tP = tEnd - 0.012;
        env.gain.setValueAtTime(0.0001, t1);
        env.gain.exponentialRampToValueAtTime(lo, t1 + att);
        const S = 24, swell = new Float32Array(S);
        for (let i = 0; i < S; i++) { const u = i / (S - 1); swell[i] = lo * Math.pow(10, WHISTLE_SWELL_DB * u * u / 20); }
        env.gain.setValueCurveAtTime(swell, tS, tP - tS);   // holds lo from t1 + att until tS
        env.gain.linearRampToValueAtTime(0, tEnd);
        src.connect(fc); fc.connect(mk); mk.connect(env);
        env.connect(this._amb);
        src.start(t1, (this._voice++ * 0.293) % 0.9);
        src.stop(tEnd + 0.005);
        src.onended = () => { this._whistles = Math.max(0, this._whistles - 1); };
    }

    // Two plain synth voices (the nuke's and the splash's sounds, after Defense of the Dominion's SFX): filtered
    // noise or a tone sweeping f0 -> f1 over dur, a 4 ms attack and an exponential decay, into the bus (or out).
    _noise(t, dur, f0, f1, gain, type = 'bandpass', q = 1.2, out = this._bus) {
        const ac = this.ctx, src = ac.createBufferSource();
        src.buffer = this._noiseBuf; src.loop = true;
        const flt = ac.createBiquadFilter(); flt.type = type; flt.Q.value = q;
        flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(flt); flt.connect(g); g.connect(out);
        src.start(t, (this._voice++ * 0.211) % 0.9); src.stop(t + dur + 0.02);
    }
    _tone(t, dur, f0, f1, gain, type = 'square', out = this._bus) {
        const ac = this.ctx, o = ac.createOscillator(); o.type = type;
        o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + dur + 0.02);
    }
    _panned(pan) {
        if (!pan || !this.ctx.createStereoPanner) return this._bus;
        const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(this._bus); return p;
    }

    // A bomb in a lake (splash.js), over its muffled explosion: the water thrown up (a hiss swelling and falling),
    // the column crashing back down (a longer, softer wash from ~1.6 s).
    splash(opts) {
        if (!this._live()) return;
        const t = this.ctx.currentTime, out = this._panned(opts && opts.pan);
        this._noise(t + 0.02, 1.3, 2400, 900, 0.35, 'bandpass', 0.6, out);
        this._noise(t + 0.02, 0.5, 700, 160, 0.3, 'lowpass', 0.7, out);
        this._noise(t + 1.5, 2.2, 3200, 1400, 0.16, 'bandpass', 0.5, out);
        this._noise(t + 1.7, 1.6, 900, 300, 0.12, 'lowpass', 0.7, out);
    }

    // The nuke (nuke.js), after Defense of the Dominion's: kind 'warn' (four two-tone beeps), 'boom' (the
    // detonation), 'shock' (the front passing the view: a crack and a deep thud), 'rumble' (the long tail).
    nuke(kind) {
        if (!this._live()) return;
        const t = this.ctx.currentTime;
        if (kind === 'warn') for (let i = 0; i < 4; i++) { this._tone(t + i * 0.5, 0.14, 880, 860, 0.09); this._tone(t + i * 0.5 + 0.2, 0.14, 660, 650, 0.07); }
        else if (kind === 'boom') { this._noise(t, 2.2, 2200, 38, 1.0, 'lowpass', 0.6); this._tone(t, 2.0, 48, 24, 0.9, 'sine'); this._noise(t + 0.05, 0.5, 4000, 900, 0.35, 'highpass'); }
        else if (kind === 'shock') { this._noise(t, 1.0, 3200, 45, 0.8, 'lowpass', 0.6); this._noise(t, 0.3, 5000, 900, 0.4, 'highpass'); this._tone(t, 2.2, 46, 21, 0.8, 'sine'); this._tone(t + 0.02, 0.8, 90, 35, 0.35, 'triangle'); }
        else if (kind === 'rumble') { for (let i = 0; i < 5; i++) this._noise(t + i * 0.75, 1.1, 520 * 0.8 ** i, 60, 0.4 * 0.78 ** i, 'lowpass', 0.4); this._tone(t, 4.5, 31, 20, 0.35, 'sine'); }
    }

    // Bomb-rack clunk: sines at 180 and 430 Hz over 60 ms, 0.35, plus a small metal tick.
    release() {
        if (!this._live()) return;
        const ac = this.ctx, t = ac.currentTime;
        this._ambCheck(t);
        const cut = this._gapCut(t, 0.07);   // inside / running into a pre-impact silence: skip / cut
        if (cut < 0) return;
        const out = ac.createGain();
        out.gain.setValueAtTime(0.35, t);
        if (cut < Infinity) { out.gain.setValueAtTime(0.35, Math.max(t, cut - 0.005)); out.gain.linearRampToValueAtTime(0, cut); }
        out.connect(this._amb);
        for (const [f, a] of [[180, 0.6], [430, 0.35]]) {
            const o = ac.createOscillator();
            o.frequency.setValueAtTime(f, t);
            o.frequency.exponentialRampToValueAtTime(f * 0.93, t + 0.06);
            const g = ac.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(a, t + 0.002);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
            o.connect(g); g.connect(out);
            o.start(t); o.stop(t + 0.07);
        }
        const n = ac.createBufferSource();
        n.buffer = this._noiseBuf;
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 1.5;
        const ng = ac.createGain();
        ng.gain.setValueAtTime(0.0001, t);
        ng.gain.exponentialRampToValueAtTime(0.3, t + 0.001);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.014);
        n.connect(bp); bp.connect(ng); ng.connect(out);
        n.start(t, (this._voice++ * 0.137) % 0.9); n.stop(t + 0.02);
    }

    // Jet pass. sec = the warp window (warp-in -> warp-out; SPEC 1.8.3: release 0.6 s after warp-in,
    // warp-out 0.8 s after it), relSec = the release time after warp-in if the caller knows it (else
    // min(0.6 s, sec / 2); aircraftFx releases 0.583 s after warp-in). The fighter is closest (loudest) at the release; the pitch
    // follows a moving-source Doppler curve, so it drops as the jet passes; the sound pans left -> right
    // (lanes enter bottom-left and leave top-right) and fades out by warp-out + 0.5 s.
    flyby(sec = 1.4, relSec) {
        if (!this._live()) return;
        const ac = this.ctx, t = ac.currentTime;
        this._ambCheck(t);
        const win = Math.min(Math.max(Number(sec) || 1.4, 0.4), 6);
        const rel = Number(relSec), tRel = Math.min(Math.max(Number.isFinite(rel) ? rel : Math.min(0.6, 0.5 * win), 0.1), win);
        const end = win + 0.5;
        const beta = 0.27, tau = 0.2;   // Doppler: source speed / speed of sound; closest-approach time scale
        const P = 64;
        const dop = new Float32Array(P), amp = new Float32Array(P), pan = new Float32Array(P);
        const bpf = new Float32Array(P), whine = new Float32Array(P), air = new Float32Array(P);
        for (let i = 0; i < P; i++) {
            const s = end * i / (P - 1);
            const x = (s - tRel) / tau, r = Math.sqrt(1 + x * x);
            const D = 1 / (1 + beta * x / r);           // approaching (x < 0): higher; receding: lower
            const near = 1 / r;
            const env = smooth01(0, 0.07, s) * (s > win ? 1 - smooth01(win, end, s) : 1);
            dop[i] = D;
            amp[i] = 0.0001 + 0.3 * Math.pow(near, 1.3) * env;
            pan[i] = 0.65 * x / r;
            bpf[i] = 620 * Math.pow(D, 1.6);            // ~1.05 kHz approaching -> ~0.42 kHz leaving
            whine[i] = 1150 * D;                         // ~1.5 kHz -> ~0.9 kHz
            air[i] = 1200 + 5000 * near * near;          // air absorption: duller when far
        }
        const v = this._voice++;
        const out = ac.createGain();
        out.gain.setValueCurveAtTime(amp, t, end);
        let head = out;
        if (ac.createStereoPanner) {
            const p = ac.createStereoPanner();
            p.pan.setValueCurveAtTime(pan, t, end);
            out.connect(p); head = p;
        }
        head.connect(this._amb);
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass'; lp.Q.value = 0.5;
        lp.frequency.setValueCurveAtTime(air, t, end);
        lp.connect(out);
        // roar: pink noise, Doppler-resampled, through a sweeping band-pass
        const roar = ac.createBufferSource();
        roar.buffer = this._pinkBuf; roar.loop = true;
        roar.playbackRate.setValueCurveAtTime(dop, t, end);
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass'; bp.Q.value = 0.8;
        bp.frequency.setValueCurveAtTime(bpf, t, end);
        roar.connect(bp); bp.connect(lp);
        // body: the same roar, low-passed (the rumble of the engines going over)
        const lo = ac.createBiquadFilter();
        lo.type = 'lowpass'; lo.frequency.value = 260; lo.Q.value = 0.6;
        const lg = ac.createGain(); lg.gain.value = 0.9;
        roar.connect(lo); lo.connect(lg); lg.connect(out);
        // whine: a soft sawtooth turbine tone, 1.5 -> 0.9 kHz
        const osc = ac.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueCurveAtTime(whine, t, end);
        osc.detune.value = ((v * 37) % 60) - 30;
        const wl = ac.createBiquadFilter();
        wl.type = 'lowpass'; wl.frequency.value = 2400; wl.Q.value = 0.5;
        const wg = ac.createGain(); wg.gain.value = 0.11;
        osc.connect(wl); wl.connect(wg); wg.connect(lp);
        roar.start(t, (v * 0.379) % 0.9); osc.start(t);
        roar.stop(t + end + 0.05); osc.stop(t + end + 0.05);
    }

    warpIn() { this._warp(1); }
    warpOut() { this._warp(-1); }

    // Warp "zip": a sine 300 -> 2400 Hz (in) or 2400 -> 300 Hz (out) over 140 ms, a shimmer of three
    // detuned sines at 3-4 kHz decaying over 250 ms, an air whoosh and a soft low thump.
    _warp(dir) {
        if (!this._live()) return;
        const ac = this.ctx, t = ac.currentTime;
        this._ambCheck(t);
        // keep the pre-impact silence clean: a warp inside one is not played, and a warp that would run into
        // one (a level-bombing fighter warps out ~100 ms before its bomb lands) is cut where it starts
        const cut = this._gapCut(t, 0.4);
        if (cut < 0) return;
        const out = ac.createGain();
        out.gain.setValueAtTime(0.2, t);
        if (cut < Infinity) { out.gain.setValueAtTime(0.2, Math.max(t, cut - 0.01)); out.gain.linearRampToValueAtTime(0, cut); }
        out.connect(this._amb);
        const tone = (type, f0, f1, dur, peak, a, hold, end, detune = 0) => {
            const o = ac.createOscillator();
            o.type = type;
            o.frequency.setValueAtTime(f0, t + a);
            if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + dur);
            o.detune.value = detune;
            const g = ac.createGain();
            g.gain.setValueAtTime(0.0001, t + a);
            g.gain.exponentialRampToValueAtTime(peak, t + a + 0.004);
            g.gain.setValueAtTime(peak, t + Math.max(hold, a + 0.004));
            g.gain.exponentialRampToValueAtTime(0.0001, t + end);
            o.connect(g); g.connect(out);
            o.start(t + a); o.stop(t + end + 0.02);
        };
        tone('sine', dir > 0 ? 300 : 2400, dir > 0 ? 2400 : 300, 0.14, 0.35, 0, 0.11, 0.17);          // zip
        const sh = dir > 0 ? 0.1 : 0.0;                                                               // shimmer
        [3150, 3420, 3870].forEach((f, i) => tone('sine', f, f * (dir > 0 ? 1.02 : 0.97), 0.25, 0.14, sh, sh + 0.006, sh + 0.25, (i - 1) * 9));
        const n = ac.createBufferSource();                                                            // whoosh
        n.buffer = this._noiseBuf;
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass'; bp.Q.value = 1.3;
        bp.frequency.setValueAtTime(dir > 0 ? 700 : 5000, t);
        bp.frequency.exponentialRampToValueAtTime(dir > 0 ? 5000 : 700, t + 0.2);
        const ng = ac.createGain();
        ng.gain.setValueAtTime(0.0001, t);
        ng.gain.exponentialRampToValueAtTime(0.45, t + 0.03);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
        n.connect(bp); bp.connect(ng); ng.connect(out);
        n.start(t, (this._voice++ * 0.211) % 0.7); n.stop(t + 0.26);
        tone('sine', 150, 55, 0.12, 0.35, 0, 0.004, 0.16);                                             // thump
    }
}
