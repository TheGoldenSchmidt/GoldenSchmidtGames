/**
 * Timing for the combat animation pilot: keyed poses with an easing per segment instead of one
 * smooth spline through every key. Strikes accelerate into contact ("in"/"snap") and brake after
 * it ("out"), guards and idles stay smooth (Catmull-Rom as in max-animation-styles.mjs).
 *
 * keys: [time in s, pose parameters (over POSE_BASE), ease of the segment arriving at this key]
 * lag:  { "Head.r": .03, … } channels that trail the body by that many seconds (overlap); the lag
 *       fades out before the end so every clip still ends exactly on its last key.
 */
import { POSE_BASE } from "./max-animation-styles.mjs";

const NAMES = Object.keys(POSE_BASE);
const SIZES = NAMES.map(n => [].concat(POSE_BASE[n]).length);
const flat = pose => NAMES.flatMap(n => [].concat(pose[n] ?? POSE_BASE[n]));
const unflat = values => {
  const p = {}; let at = 0;
  NAMES.forEach((n, i) => { const v = values.slice(at, at + SIZES[i]); p[n] = SIZES[i] === 1 ? v[0] : v; at += SIZES[i]; });
  return p;
};

/** Easing of a segment, u in 0…1. */
export const EASE = {
  linear: u => u,
  in: u => u * u,
  snap: u => u * u * u,
  // Strikes: accelerate into the contact over two or three frames.
  strike: u => u ** 2.4,
  out: u => 1 - (1 - u) ** 2,
  brake: u => 1 - (1 - u) ** 3,
  inout: u => u * u * (3 - 2 * u),
  // Out with a small overshoot (≈ 8 %) that settles on the key.
  settle: u => { const s = 1.25, v = u - 1; return 1 + (s + 1) * v ** 3 + s * v ** 2; }
};

/** Pose parameters at time t for keyed poses (see file comment). */
export function timeline(entries, { loop = false, lag = {} } = {}) {
  const keys = entries.map(([t, pose, ease]) => ({ t, v: flat(pose), ease: ease ?? "smooth" }));
  const duration = keys.at(-1).t, n = keys.length;
  for (let i = 1; i < n; i++) if (!(keys[i].t > keys[i - 1].t)) throw new Error(`Zeitmarken nicht aufsteigend bei ${keys[i].t}`);
  for (const k of keys) if (k.ease !== "smooth" && !EASE[k.ease]) throw new Error(`Unbekannte Kurve ${k.ease}`);
  const at = j => {
    if (!loop) return keys[Math.min(n - 1, Math.max(0, j))];
    const wraps = Math.floor(j / (n - 1)), k = keys[j - wraps * (n - 1)];
    return { t: k.t + wraps * duration, v: k.v };
  };
  const evaluate = t => {
    let i = keys.findIndex((k, j) => j < n - 1 && t >= k.t && t <= keys[j + 1].t);
    if (i < 0) i = t < keys[0].t ? 0 : n - 2;
    const k1 = keys[i], k2 = keys[i + 1], span = Math.max(1e-6, k2.t - k1.t), u = Math.min(1, Math.max(0, (t - k1.t) / span));
    if (k2.ease !== "smooth") { const e = EASE[k2.ease](u); return k1.v.map((a, c) => a + (k2.v[c] - a) * e); }
    // Non-uniform Catmull-Rom; tangents are zero next to eased segments so holds stay holds.
    const k0 = at(i - 1), k3 = at(i + 2), u2 = u * u, u3 = u2 * u;
    const stopIn = k1.ease !== "smooth" && !loop, stopOut = i + 2 < n && keys[i + 2].ease !== "smooth";
    return k1.v.map((p1, c) => {
      const p0 = k0.v[c], p2 = k2.v[c], p3 = k3.v[c];
      const m1 = stopIn ? 0 : (p2 - p0) / Math.max(1e-6, k2.t - k0.t) * span, m2 = stopOut ? 0 : (p3 - p1) / Math.max(1e-6, k3.t - k1.t) * span;
      return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
    });
  };
  const lagged = Object.entries(lag);
  const sample = t => {
    const p = unflat(evaluate(t));
    for (const [name, seconds] of lagged) {
      // Fade the lag in over the first 0.1 s and out over the last 0.15 s: the clip starts and ends on its keys.
      const fade = loop ? 1 : Math.min(1, t / .1, (duration - t) / .15);
      const shifted = loop ? (t - seconds + duration) % duration : Math.max(0, t - seconds * Math.max(0, fade));
      p[name] = unflat(evaluate(shifted))[name];
    }
    return p;
  };
  return { duration, sample };
}

/** Root path of a clip, one [z, y] in metres per frame, from its keys [t, z, y, ease]. */
export function pathOf(keys, duration, FPS = 30) {
  return Array.from({ length: Math.round(duration * FPS) + 1 }, (_, f) => {
    const t = Math.min(f / FPS, keys.at(-1)[0]), i = Math.max(1, keys.findIndex(k => k[0] >= t - 1e-6)), [a, b] = [keys[i - 1], keys[i]];
    const u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))), e = EASE[b[3] ?? "linear"](u);
    // Forward at an even pace, up and down with the easing: a leap draws a parabola.
    return [a[1] + (b[1] - a[1]) * (b[2] === a[2] ? e : u), a[2] + (b[2] - a[2]) * e].map(v => Math.round(v * 1000) / 1000 + 0);
  });
}

/** Entry of a gallery catalogue (src/figures/combatPilot*.json): marks in ms and as a phase of the clip. */
export function catalogueEntry(e, duration, poses) {
  const at = t => ({ ms: Math.round(t * 1000), phase: Math.round(t / duration * 1000) / 1000 });
  const markers = Object.fromEntries(Object.entries(e.markers ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v.map(at) : at(v)]));
  for (const v of Object.values(markers).flat()) if (v.ms < 0 || v.ms > Math.round(duration * 1000)) throw new Error(`Marke außerhalb: ${e.id}`);
  return { id: e.id, name: e.name, category: e.category, status: e.status, old: e.old, version: e.status === "behalten" ? 1 : 2,
    ms: Math.round(duration * 1000), loop: Boolean(e.loop), start: e.start, end: e.end, limb: e.limb, source: e.source ?? `Eigene Posen (${poses})`,
    ...(e.oldStage ? { oldStage: e.oldStage } : {}), ...(e.path ? { path: pathOf(e.path, duration) } : {}), ...(e.ground ? { ground: true } : {}), note: e.note ?? "", markers, chain: e.chain ? { out: at(e.chain.out), in: at(e.chain.in) } : undefined };
}
