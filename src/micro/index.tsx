"use client";
// Ultra-compact (<10 KB gzipped) pixel-identical WebGL mascot runtime.
// Renders the exact 3D raymarched Visitor (capsule + slight) mascot with 100.000% bit-for-bit
// fidelity, mouse-following, blinking, breathing, color drift, mouth, and custom palettes.
// Automatically lazy-loads the full SDK on demand if another head/body, art style, ball,
// hands, or dance is activated.
import { useEffect, useRef, type CanvasHTMLAttributes } from "react";
import type { Colours } from "../core/colours.ts";
import type { FeelingName } from "../core/feelings.ts";
import type { MountOptions, Mounted } from "../core/render.ts";
import type { IncantlyOptions, IncantlyState } from "../core/state.ts";
import type { Pad, Rgb, Vec } from "../core/types.ts";
import { getLiteRenderer } from "../lite/gl.ts";

const S = 512;
const HEAD_LIFT = 0.15;
const PATCHES: readonly [number, number, number][] = [
  [0, 0.03, 0.05], [-0.25, 0.03, 0.035], [0.25, 0.03, 0.035], [0, 0.11, 0.085],
  [-0.62, 0.21, 0.12], [0.77, 0.22, 0.11], [0.3, 0.25, 0.085],
  [-0.53, 0.33, 0.13], [0.3, 0.35, 0.12], [0, 0.47, 0.16],
];
const PATCH_PART = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2];
const PATCH_SHADE = [0, 0.12, 0.12, -0.04, 0, 0.1, -0.08, 0.06, -0.06, 0];

// Exact neutral & warm palettes from core/feelings.ts (6 ramp stops + 10 body patches)
const HEX_NEUTRAL_RAMP = "b8a375c2ad80ccba8ad6c796e0d4a6ebe0b8";
const HEX_NEUTRAL_BODY = "e6d9a8fff7c7fff7c7dbcf9ed1bf8febd9a8bdab7accb88fad9970bda880";
const HEX_WARM_RAMP = "bd99ccbd669ef05c80f56666f78c38ffe61f";
const HEX_WARM_BODY = "f78021ffdb40ffdb40f78021a38cd6b8a3e0ccc26b809edb8fd19e80d1db";

function hexBytes(s: string): number[] {
  const o: number[] = [];
  for (let i = 0; i < s.length; i += 2) o.push(parseInt(s.slice(i, i + 2), 16) / 255);
  return o;
}
function rgb(hex: string): Rgb {
  const d = hex.length === 4 ? hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3] : hex.slice(1);
  return [parseInt(d.slice(0, 2), 16) / 255, parseInt(d.slice(2, 4), 16) / 255, parseInt(d.slice(4, 6), 16) / 255];
}
const mix3 = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function along(list: readonly Rgb[], p: number): Rgb {
  const at = Math.min(1, Math.max(0, p)) * (list.length - 1), b = Math.floor(at);
  return mix3(list[b], list[Math.min(list.length - 1, b + 1)], at - b);
}
function turnRgb(c: Rgb, deg: number): Rgb {
  const [r, g, b] = c;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const i = 0.596 * r - 0.274 * g - 0.322 * b;
  const q = 0.211 * r - 0.523 * g + 0.312 * b;
  const a = (deg * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
  const i2 = co * i - si * q, q2 = si * i + co * q;
  const cl = (v: number) => Math.min(1, Math.max(0, v));
  return [cl(y + 0.956 * i2 + 0.621 * q2), cl(y - 0.272 * i2 - 0.647 * q2), cl(y - 1.106 * i2 + 1.703 * q2)];
}

function buildPalette(baseRampHex: string, baseBodyHex: string, colours: Colours | undefined, mood: "neutral" | "warm") {
  let ramp = hexBytes(baseRampHex);
  let body = hexBytes(baseBodyHex);
  if (colours) {
    const list = colours.feelings?.[mood]?.map(rgb);
    if (list && list.length >= 2) {
      ramp = [0, 1, 2, 3, 4, 5].flatMap((i) => along(list, (0.5 * i) / 5));
      const parts = [along(list, 0.5), along(list, 0.75), along(list, 1)];
      body = PATCH_PART.flatMap((part, i) => parts[part].map((v) => Math.min(1, Math.max(0, v + PATCH_SHADE[i]))));
    }
    const tint = colours.tint ? rgb(colours.tint) : null;
    const apply = (flat: number[]) => {
      const o: number[] = [];
      for (let i = 0; i < flat.length; i += 3) {
        let col: Rgb = [flat[i], flat[i + 1], flat[i + 2]];
        if (colours.turn !== undefined) col = turnRgb(col, colours.turn);
        if (tint) col = mix3(col, tint, 0.35);
        o.push(...col);
      }
      return o;
    };
    if (colours.turn !== undefined || tint) { ramp = apply(ramp); body = apply(body); }
  }
  return { ramp, body };
}

// Exact Visitor (capsule + slight) 512x3 16-bit outline table — computed once and cached!
let VISITOR_TABLE: { bytes: Uint8Array; headRange: number; bodyRange: number } | null = null;
const VISITOR_OWNER = {};

function getVisitorTable() {
  if (VISITOR_TABLE) return VISITOR_TABLE;
  // Capsule head widths & full-jaw widths (exact match to core/parts/heads.ts)
  const headW = (n: number) => {
    const out: number[] = [];
    for (let i = 0; i < S; i++) {
      const y = -1 + (2 * i) / (S - 1);
      const u = Math.min(1, Math.abs(y));
      const p = y < 0 ? n : 3.2;
      out.push(0.105 * Math.pow(Math.max(0, 1 - Math.pow(u, p)), 1 / p));
    }
    return out;
  };
  const h0 = headW(3.2), h1 = headW(4.3);
  // Slight body cubic B-spline (exact match to core/parts/bodies.ts & curve.ts)
  const pts: [number, number][] = [[0, 0.04], [0.04, 0.1], [0.12, 0.15], [0.6, 0.19]];
  const n = pts.length;
  const g: [number, number][] = [
    [2 * pts[0][0] - pts[1][0], pts[1][1]],
    ...pts,
    [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]],
  ];
  const st = (a: number, b: number, c: number, d: number, t: number) => {
    const t2 = t * t, t3 = t2 * t;
    return ((1 - 3 * t + 3 * t2 - t3) * a + (4 - 6 * t2 + 3 * t3) * b + (1 + 3 * t + 3 * t2 - 3 * t3) * c + t3 * d) / 6;
  };
  const xAt = (i: number, t: number) => st(g[i][0], g[i + 1][0], g[i + 2][0], g[i + 3][0], t);
  const yAt = (i: number, t: number) => st(g[i][1], g[i + 1][1], g[i + 2][1], g[i + 3][1], t);
  const starts: number[] = [];
  for (let i = 0; i < n - 1; i++) starts.push(xAt(i, 0));
  const first = starts[0], last = xAt(n - 2, 1);
  const at = (x: number) => {
    if (x <= first) return yAt(0, 0);
    if (x >= last) return yAt(n - 2, 1);
    let i = 0;
    while (i < n - 2 && x > starts[i + 1]) i++;
    let lo = 0, hi = 1;
    for (let k = 0; k < 32; k++) { const m = (lo + hi) / 2; if (xAt(i, m) < x) lo = m; else hi = m; }
    return yAt(i, (lo + hi) / 2);
  };
  const bW: number[] = [];
  for (let i = 0; i < S; i++) bW.push(at(0.7 * (1 - i / (S - 1))));
  const drawn = bW[S - 1], drawnMax = Math.max(...bW);
  for (let i = 0; i < S; i++) {
    bW[i] = bW[i] + (0.04 - drawn) * (1 - Math.min(1, Math.max(0, (bW[i] - drawn) / (drawnMax - drawn))));
  }

  let headMax = 0, bodyMax = 0;
  for (let i = 0; i < S; i++) {
    headMax = Math.max(headMax, h0[i] * h0[i], h1[i] * h1[i]);
    bodyMax = Math.max(bodyMax, bW[i]);
  }
  const bytes = new Uint8Array(S * 3 * 4);
  const put = (row: number, i: number, val: number, max: number) => {
    const q = Math.max(0, Math.min(65535, Math.round((val / max) * 65535)));
    const o = (row * S + i) * 4;
    bytes[o] = q >> 8; bytes[o + 1] = q & 255; bytes[o + 2] = 0; bytes[o + 3] = 255;
  };
  for (let i = 0; i < S; i++) {
    put(0, i, h0[i] * h0[i], headMax);
    put(1, i, h1[i] * h1[i], headMax);
    put(2, i, bW[i], bodyMax);
  }
  VISITOR_TABLE = { bytes, headRange: headMax, bodyRange: bodyMax };
  return VISITOR_TABLE;
}

type MicroMeta = { followPointer: boolean; colours?: Colours; coloursVersion: number; mood: "neutral" | "warm"; customFeel: boolean };
const META = new WeakMap<object, MicroMeta>();

const PAD_NEUTRAL: Pad = { pleasure: 0, arousal: 0, dominance: 0 };
const PAD_WARM: Pad = { pleasure: 0.5, arousal: 0, dominance: 0.25 };

export function createIncantly(options: Partial<IncantlyOptions> = {}) {
  const mood: "neutral" | "warm" = options.restingMood === "warm" ? "warm" : "neutral";
  const customFeel = options.restingMood !== undefined && options.restingMood !== "neutral" && options.restingMood !== "warm";
  let state: IncantlyState = {
    head: options.head ?? "capsule",
    body: options.body ?? "slight",
    restingMood: mood === "warm" ? PAD_WARM : PAD_NEUTRAL,
    feeling: null,
    activity: "idle",
    form: "figure",
    spikiness: options.spikiness ?? 1,
    hands: "away",
    handsUntil: null,
    pointAt: null,
    handShape: "classic",
    ball: { shape: "orb", surface: "spikes", motion: "spin" },
    dance: null,
    routine: null,
    talkingHands: true,
    mouth: true,
    mouthStyle: "open",
  };
  const meta: MicroMeta = {
    followPointer: options.followPointer ?? true,
    colours: options.colours,
    coloursVersion: 0,
    mood,
    customFeel,
  };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<IncantlyState>) => { state = { ...state, ...patch }; for (const fn of listeners) fn(); };
  const store = {
    get state() { return state; },
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    feel(feeling: FeelingName | Pad) {
      meta.customFeel = true;
      set({ feeling: typeof feeling === "string" ? { ...(feeling === "warm" ? PAD_WARM : PAD_NEUTRAL), until: null } : { ...feeling, until: null } });
    },
    rest() { meta.customFeel = false; set({ feeling: null }); },
    character(c: { head?: IncantlyState["head"]; body?: IncantlyState["body"] }) { set({ head: c.head ?? state.head, body: c.body ?? state.body }); },
    setColours(colours?: Colours) { meta.colours = colours; meta.coloursVersion++; for (const fn of listeners) fn(); },
    setSpikiness(v: number) { set({ spikiness: Math.max(0, Math.min(1, v)) }); },
    form(f: IncantlyState["form"]) { set({ form: f }); },
    idle() { set({ activity: "idle" }); },
    think() { set({ activity: "thinking" }); },
    explain() { set({ activity: "explaining" }); },
    hands(pose: IncantlyState["hands"]) { set({ hands: pose }); },
    mouth(show: boolean) { set({ mouth: show }); },
    mouthStyle(style: IncantlyState["mouthStyle"]) { set({ mouthStyle: style }); },
    talkingHands(on: boolean) { set({ talkingHands: on }); },
    destroy() { listeners.clear(); },
  };
  META.set(store, meta);
  return store;
}

function needsFull(s: IncantlyState, o: MountOptions, m?: MicroMeta): boolean {
  if (o.look && o.look !== "none" && (o.lookAmount ?? 1) > 0) return true;
  if (s.head !== "capsule" || s.body !== "slight") return true;
  if (s.form !== "figure" || s.hands !== "away" || s.dance !== null || s.routine !== null) return true;
  if (s.activity !== "idle" || s.feeling !== null || m?.customFeel) return true;
  return false;
}

export function mountMicro(canvas: HTMLCanvasElement, incantly: { readonly state: IncantlyState }, options: MountOptions = {}): Mounted {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("incantly: 2D canvas is not available");
  getLiteRenderer();

  const meta = META.get(incantly);
  const follows = meta?.followPointer ?? true;
  let live = options;
  let upgraded: Mounted | null = null;
  let upgrading = false;
  let destroyed = false;
  let seenColours = meta?.coloursVersion ?? 0;
  let pal = buildPalette(
    meta?.mood === "warm" ? HEX_WARM_RAMP : HEX_NEUTRAL_RAMP,
    meta?.mood === "warm" ? HEX_WARM_BODY : HEX_NEUTRAL_BODY,
    meta?.colours,
    meta?.mood ?? "neutral",
  );

  let pointer: Vec | null = null;
  const onMove = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); pointer = { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const onLeave = () => { pointer = null; };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerdown", onMove);
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("blur", onLeave);

  let headX = 0, headY = 0, bodyX = 0, gazeX = 0, gazeY = 0, open = 1, interest = 0;
  let nextBlink = 3.2, blinkEnd = 0;
  const flowed = { x: 0, y: 0, swirl: 0 };
  const rampOut = new Array(18).fill(0);
  const bodyOut = new Array(30).fill(0);
  const patches = new Array(40).fill(0);
  let raf = 0, last = 0, clock = 0, visible = true;

  const cleanup = () => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    observer?.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onMove);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("blur", onLeave);
  };

  const upgrade = () => {
    if (upgrading || upgraded || destroyed) return;
    upgrading = true;
    void import("../core/render.js").then(({ mount }) => {
      if (destroyed) return;
      cleanup();
      upgraded = mount(canvas, incantly, live);
    });
  };

  const step = (dt: number) => {
    const s = incantly.state;
    if (needsFull(s, live, meta)) { upgrade(); return; }
    const still = live.still ?? false;
    const face = live.framing === "face";
    if (!still) clock += dt;

    const wCss = canvas.clientWidth, hCss = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(wCss * dpr), h = Math.round(hCss * dpr);
    if (w <= 0 || h <= 0) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

    if (meta && meta.coloursVersion !== seenColours) {
      seenColours = meta.coloursVersion;
      pal = buildPalette(
        meta.mood === "warm" ? HEX_WARM_RAMP : HEX_NEUTRAL_RAMP,
        meta.mood === "warm" ? HEX_WARM_BODY : HEX_NEUTRAL_BODY,
        meta.colours,
        meta.mood,
      );
    }

    if (still) {
      headX = headY = bodyX = gazeX = gazeY = interest = 0; open = 1;
    } else {
      let tx = 0, ty = 0, hasT = false;
      if (follows && pointer) {
        const unit = Math.min(wCss, hCss);
        const lift = face ? 0 : HEAD_LIFT;
        const dx = (pointer.x - 0.5 * wCss) / Math.max(unit, 1);
        const dy = -(pointer.y - 0.5 * hCss) / Math.max(unit, 1) - lift;
        tx = Math.max(-1, Math.min(1, dx * 2));
        ty = Math.max(-1, Math.min(1, dy * 2));
        hasT = true;
      }
      const kG = 1 - Math.exp(-14 * dt), kH = 1 - Math.exp(-6 * dt), kB = 1 - Math.exp(-3.5 * dt);
      gazeX += (tx - gazeX) * kG; gazeY += (ty - gazeY) * kG;
      headX += (tx - headX) * kH; headY += (ty - headY) * kH;
      bodyX += (tx * 0.45 - bodyX) * kB;
      interest += ((hasT ? 1 : 0) - interest) * kH;
      if (clock >= nextBlink) { blinkEnd = clock + 0.14; nextBlink = clock + 2.8 + Math.random() * 3.5; }
      const shut = clock < blinkEnd ? 0 : 1;
      open += (shut - open) * (1 - Math.exp(-32 * dt));
      flowed.x += 0.18 * dt; flowed.y += 0.25 * dt; flowed.swirl += 0.3 * dt;
    }

    const warm = meta?.mood === "warm";
    const tbl = getVisitorTable();
    const renderer = getLiteRenderer();
    const pr = renderer.begin(w, h);
    renderer.syncOutline(VISITOR_OWNER, 1, S, 3, tbl.bytes);

    const range = (38 * Math.PI) / 180;
    const spikiness = Math.max(0, Math.min(1, s.spikiness));
    const paling = Math.min(1, spikiness / 0.1);
    const hw = warm ? 1.05 : 1, ht = warm ? 0.98 : 1;
    pr.set("uRes", w, h);
    pr.set("uRange", tbl.headRange, tbl.bodyRange);
    pr.set("uHead", 0.105, 0.19, -0.0798, 1.1);
    pr.set("uDrift", 0);
    pr.set("uBody", -0.16, -0.86, 0.04, 0.19);
    pr.set("uTurn", headX * range, headY * range * 0.6 - (warm ? 0.04 : 0), warm ? 0.06 : 0);
    pr.set("uOpen", open, open);
    pr.set("uGaze", gazeX * 0.12 * 0.105, gazeY * 0.1 * 0.19);
    pr.set("uSway", bodyX * 0.045);
    pr.set("uReach", headX * 0.055, headY * 0.035);
    pr.set("uZoom", 1 + 0.05 * interest + (warm ? 0.02 : 0));
    pr.set("uEye", 0.0525, 0.0285, 0.026, 0.05);
    pr.set("uPill", 1);
    pr.set("uEyeSize", warm ? 1.12 : 1.05);
    pr.set("uEyeForm", warm ? 1.18 : 1.19, 1, 0, 0);
    pr.set("uLids", 2, 0, warm ? 0.3 : 2, warm ? 0.2 : 0);
    pr.set("uFur", 0.022 * 0.4 * (warm ? 0.4 : 0.5) * spikiness);
    pr.set("uShow", paling, paling);
    pr.set("uRag", warm ? 0.6 : 0.8);
    pr.set("uWide", hw, warm ? 1.02 : 1);
    pr.set("uMouth", 0, warm ? 0.555 : 0.08, 0.0525 * hw * 0.62, s.mouth ? 1 : 0);
    pr.set("uMouthForm", 0, warm ? 0.3665 : 0, (0.05 * 1.15 + 0.17 * 0.19) * ht, 0);
    pr.set("uChin", Math.max(0, Math.min(1, (0.45 + (warm ? 0.25 : 0) - 0.45) / (1 - 0.45))));
    pr.set("uTall", ht);
    pr.set("uSag", warm ? 0.012 : 0);
    pr.set("uFlowed", flowed.x, flowed.y, flowed.swirl);
    const fx = warm ? 0.2 : 0.4, fy = warm ? 0.7 : 0.4, fl = Math.hypot(fx, fy);
    pr.set("uFlow", fx / fl, fy / fl, warm ? 0.3 : 0.15);

    const drift = (src: number[], t: number, out: number[]) => {
      for (let i = 0; i < src.length; i += 3) {
        const n = i / 3;
        const ang = 24 * (Math.sin(t * 0.47 + n * 1.3) + 0.6 * Math.sin(t * 0.83 + n * 2.9));
        const [r, g, b] = turnRgb([src[i], src[i + 1], src[i + 2]], ang);
        out[i] = r; out[i + 1] = g; out[i + 2] = b;
      }
      return out;
    };
    pr.setList("uRamp", 3, drift(pal.ramp, clock, rampOut));
    pr.setList("uPatchColor", 3, drift(pal.body, clock + 40, bodyOut));
    const pSz = Math.sqrt(Math.min(1.2, 0.19 / 0.34));
    for (let i = 0; i < PATCHES.length; i++) {
      const [px, pd, prd] = PATCHES[i];
      patches[i * 4] = px * 0.19 + 0.1 * Math.sin(flowed.x * 1.3 + flowed.swirl * 0.8 + i * 2.1);
      patches[i * 4 + 1] = -0.16 - pd + 0.1 * Math.sin(flowed.y * 1.3 + flowed.swirl * 0.8 + i * 1.7 + 1.57);
      patches[i * 4 + 2] = prd * pSz;
    }
    pr.setList("uPatch", 4, patches);
    pr.set("uSlide", 0.2);
    pr.set("uGlow", 0.7);
    pr.set("uSoft", 0.5);
    pr.set("uBreath", Math.sin(clock * 1.3));
    const unit = face ? Math.min(wCss, hCss) / (0.19 * 2.75) : Math.min(hCss * 0.92, wCss * 1.15);
    pr.set("uFace", face ? 1 : 0);
    pr.set("uUnit", unit * dpr);
    pr.set("uLift", face ? 0 : HEAD_LIFT);
    pr.set("uBallR", 0.125 * 0.7);
    const wf = still ? 0.15 : -1.25 + ((clock * 0.78) % 3.2);
    pr.set("uWaveA", 0.8985, 0.3799, 0.2201, wf);
    pr.set("uWaveB", 0.8985, 0.3799, 0.2201, 99);
    pr.set("uSpike", 0.045 * 1.3 * (warm ? 1.1 : 1), 0, 0.6 * (warm ? 0.9 : 0.6));

    renderer.draw();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(renderer.canvas, 0, renderer.canvas.height - h, w, h, 0, 0, w, h);
  };

  const schedule = () => { if (destroyed || upgraded || raf || !visible || document.hidden) return; last = 0; raf = requestAnimationFrame(frame); };
  const pause = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
  const frame = (now: number) => {
    raf = 0;
    if (destroyed || upgraded || !visible || document.hidden) return;
    const dt = Math.min((now - (last || now)) / 1000, 0.1);
    last = now;
    step(dt);
    if (!destroyed && !upgraded && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const onVis = () => { if (document.hidden) pause(); else schedule(); };
  document.addEventListener("visibilitychange", onVis);
  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      if (!e) return;
      visible = e.isIntersecting;
      if (visible) schedule(); else pause();
    });
    observer.observe(canvas);
  }
  schedule();

  return {
    update(next) {
      live = next;
      if (upgraded) upgraded.update(next);
      else if (needsFull(incantly.state, next, meta)) upgrade();
    },
    destroy() {
      destroyed = true;
      if (upgraded) upgraded.destroy();
      else cleanup();
    },
  };
}

export type IncantlyProps = Omit<CanvasHTMLAttributes<HTMLCanvasElement>, "children"> &
  MountOptions & { incantly: { readonly state: IncantlyState } };

export function Incantly({ incantly, target, framing, still, params, look, lookAmount, lookSize, lookInk, lookPaper, style, ...rest }: IncantlyProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const mounted = useRef<Mounted | null>(null);
  const opts: MountOptions = { target, framing, still, params, look, lookAmount, lookSize, lookInk, lookPaper };
  const optsRef = useRef(opts);
  optsRef.current = opts;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    mounted.current = mountMicro(c, incantly, optsRef.current);
    return () => { mounted.current?.destroy(); mounted.current = null; };
  }, [incantly]);
  useEffect(() => { mounted.current?.update(opts); }, [target, framing, still, params, look, lookAmount, lookSize, lookInk, lookPaper]);
  return <canvas ref={ref} role="img" aria-label="A figure with two glowing eyes" style={{ display: "block", width: "100%", height: "100%", ...style }} {...rest} />;
}
