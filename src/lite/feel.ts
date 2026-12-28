// Compact feeling, activity, PAD, and colour engine for incantly-mascot/lite.
// Unpacks src/lite/packed.ts (auto-generated from core/) with exact math parity.
import type { Activity } from "../core/activities.ts";
import type { Colours } from "../core/colours.ts";
import { BODY_PATCHES, HEAD_RAMP } from "../core/data.ts";
import type { FeelingName } from "../core/feelings.ts";
import type { Pad, Rgb } from "../core/types.ts";
import { A_BASE, A_KEYS, A_PACK, F_BASE, F_KEYS, F_PACK } from "./packed.ts";

export type LiteFeeling = Record<string, any> & { ramp: number[]; body: number[] };

export const FEELING_NAMES = Object.keys(F_PACK) as FeelingName[];

function hexBytes(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 2) out.push(parseInt(s.slice(i, i + 2), 16) / 255);
  return out;
}

export const PAD_POINTS: Record<string, Pad> = {};
export const FEELINGS: Record<string, LiteFeeling> = {};
for (const name of FEELING_NAMES) {
  const row = F_PACK[name];
  const [p, a, d] = row[0] as [number, number, number];
  PAD_POINTS[name] = { pleasure: p, arousal: a, dominance: d };
  const f: LiteFeeling = { ramp: hexBytes(row[1]), body: hexBytes(row[2]) };
  for (let i = 0; i < F_KEYS.length; i++) f[F_KEYS[i]] = F_BASE[i];
  for (let i = 3; i < row.length; i += 2) f[F_KEYS[row[i]]] = row[i + 1];
  FEELINGS[name] = f;
}

export const ACTIVITY_VALUES: Record<string, Record<string, number>> = {};
for (const [name, diffs] of Object.entries(A_PACK)) {
  const obj: Record<string, number> = {};
  for (let i = 0; i < A_KEYS.length; i++) obj[A_KEYS[i]] = A_BASE[i];
  for (let i = 0; i < diffs.length; i += 2) obj[A_KEYS[diffs[i]]] = diffs[i + 1];
  ACTIVITY_VALUES[name] = obj;
}

export const isTalking = (a: Activity) => a === "speaking" || a === "explaining";
export const padFor = (name: FeelingName): Pad => PAD_POINTS[name] ?? PAD_POINTS.neutral;
export const copyFeeling = (f: LiteFeeling): LiteFeeling => ({ ...f, ramp: [...f.ramp], body: [...f.body] });

export function turned(color: Rgb, degrees: number): Rgb {
  const [r, g, b] = color;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const i = 0.596 * r - 0.274 * g - 0.322 * b;
  const q = 0.211 * r - 0.523 * g + 0.312 * b;
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  const i2 = c * i - s * q, q2 = s * i + c * q;
  const cl = (v: number) => Math.min(1, Math.max(0, v));
  return [cl(y + 0.956 * i2 + 0.621 * q2), cl(y - 0.272 * i2 - 0.647 * q2), cl(y - 1.106 * i2 + 1.703 * q2)];
}

function rgbFrom(hex: string): Rgb {
  const d = hex.length === 4 ? hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3] : hex.slice(1);
  return [parseInt(d.slice(0, 2), 16) / 255, parseInt(d.slice(2, 4), 16) / 255, parseInt(d.slice(4, 6), 16) / 255];
}
const mixed = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function along(list: readonly Rgb[], place: number): Rgb {
  const at = Math.min(1, Math.max(0, place)) * (list.length - 1);
  const b = Math.floor(at);
  return mixed(list[b], list[Math.min(list.length - 1, b + 1)], at - b);
}
const PATCH_PART = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2];
const PATCH_SHADE = [0, 0.12, 0.12, -0.04, 0, 0.1, -0.08, 0.06, -0.06, 0];
function bodyFrom(chest: Rgb, shoulders: Rgb, base: Rgb): number[] {
  const parts = [chest, shoulders, base];
  return PATCH_PART.flatMap((part, i) => parts[part].map((v) => Math.min(1, Math.max(0, v + PATCH_SHADE[i]))));
}

export function feelingsWith(colours?: Colours): Record<string, LiteFeeling> {
  if (!colours) return FEELINGS;
  const { turn, tint, feelings } = colours;
  const towards = tint ? rgbFrom(tint) : null;
  const changed = (flat: number[]) => {
    const out: number[] = [];
    for (let i = 0; i < flat.length; i += 3) {
      let c: Rgb = [flat[i], flat[i + 1], flat[i + 2]];
      if (turn !== undefined) c = turned(c, turn);
      if (towards) c = mixed(c, towards, 0.35);
      out.push(...c);
    }
    return out;
  };
  const out: Record<string, LiteFeeling> = {};
  for (const name of FEELING_NAMES) {
    const list = feelings?.[name]?.map(rgbFrom);
    const designed = FEELINGS[name];
    if (!list && turn === undefined && !towards) { out[name] = designed; continue; }
    const ramp = list ? HEAD_RAMP.flatMap((_, i) => along(list, (0.5 * i) / (HEAD_RAMP.length - 1))) : designed.ramp;
    const body = list ? bodyFrom(along(list, 0.5), along(list, 0.75), along(list, 1)) : designed.body;
    out[name] = { ...designed, ramp: changed(ramp), body: changed(body) };
  }
  return out;
}

export function feelingsFor(feelings: Record<string, LiteFeeling>, overrides?: Record<string, any>): Record<string, LiteFeeling> {
  if (!overrides) return feelings;
  const out = { ...feelings };
  for (const name of FEELING_NAMES) if (overrides[name]) out[name] = { ...feelings[name], ...overrides[name] };
  return out;
}

export function feelingAt(at: Pad, out: LiteFeeling, feelings: Record<string, LiteFeeling> = FEELINGS): LiteFeeling {
  let on: string | undefined;
  let total = 0;
  const w: Record<string, number> = {};
  for (const n of FEELING_NAMES) {
    const p = PAD_POINTS[n];
    const d = Math.hypot(at.pleasure - p.pleasure, at.arousal - p.arousal, at.dominance - p.dominance);
    if (d < 1e-4) { on = n; break; }
  }
  for (const n of FEELING_NAMES) {
    const p = PAD_POINTS[n];
    const d = Math.hypot(at.pleasure - p.pleasure, at.arousal - p.arousal, at.dominance - p.dominance);
    w[n] = on ? (n === on ? 1 : 0) : 1 / Math.pow(d, 4);
    total += w[n];
  }
  for (const k of F_KEYS) {
    let sum = 0;
    for (const n of FEELING_NAMES) sum += feelings[n][k] * (w[n] / total);
    out[k] = sum;
  }
  for (const key of ["ramp", "body"] as const) {
    const len = feelings.neutral[key].length;
    for (let i = 0; i < len; i++) {
      let sum = 0;
      for (const n of FEELING_NAMES) sum += feelings[n][key][i] * (w[n] / total);
      out[key][i] = sum;
    }
  }
  return out;
}

export const EASED = { over: 0.75, settle: 7.2, eyes: 1.5, shapes: 1.25, shapeDamping: 0.65, colours: 0.6 };
const EYES = new Set(["eyeWide", "eyeTall", "eyeTilt", "eyeSize", "uneven", "lidTop", "lidTopLean", "lidBottom", "lidBottomLean", "gazeX", "gazeY"]);
const LOOSE = new Set(["headWide", "headTall", "shoulders", "chin", "sag", "lift", "nod", "roll", "lean"]);
const SPEEDS = new WeakMap<object, Record<string, number>>();
const CSPEEDS = new WeakMap<object, { ramp: number[]; body: number[] }>();

function sprung(v: number, s: number, t: number, w: number, z: number, dt: number, steps: number): [number, number] {
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s += (-w * w * (v - t) - 2 * z * w * s) * h;
    v += s * h;
  }
  return [v, s];
}

export function easeNumbers(now: Record<string, any>, to: Record<string, any>, dt: number, over: number) {
  if (dt <= 0) return;
  const base = EASED.settle / Math.max(0.05, over);
  let sp = SPEEDS.get(now);
  if (!sp) SPEEDS.set(now, (sp = {}));
  const steps = Math.max(1, Math.ceil(dt * 240));
  for (const k of Object.keys(to)) {
    const t = to[k], c = now[k];
    if (typeof t !== "number" || c === undefined || (c === t && !sp[k])) continue;
    const sh = LOOSE.has(k) && !EYES.has(k);
    const w = base * (EYES.has(k) ? EASED.eyes : sh ? EASED.shapes : 1);
    const [v, s] = sprung(c, sp[k] ?? 0, t, w, sh ? EASED.shapeDamping : 1, dt, steps);
    now[k] = v; sp[k] = s;
  }
}

export function feelEased(now: LiteFeeling, to: LiteFeeling, dt: number, over: number) {
  if (dt <= 0) return;
  easeNumbers(now, to, dt, over);
  const base = EASED.settle / Math.max(0.05, over);
  const steps = Math.max(1, Math.ceil(dt * 240));
  let cs = CSPEEDS.get(now);
  if (!cs) CSPEEDS.set(now, (cs = { ramp: [], body: [] }));
  for (const key of ["ramp", "body"] as const) {
    const list = now[key], target = to[key];
    for (let i = 0; i < target.length; i++) {
      const [v, s] = sprung(list[i], cs[key][i] ?? 0, target[i], base * EASED.colours, 1, dt, steps);
      list[i] = v; cs[key][i] = s;
    }
  }
}

export function settleFeeling(now: LiteFeeling, to: LiteFeeling) {
  for (const k of F_KEYS) now[k] = to[k];
  now.ramp = [...to.ramp];
  now.body = [...to.body];
  SPEEDS.delete(now);
  CSPEEDS.delete(now);
}

export function settleNumbers(now: Record<string, any>, to: Record<string, any>) {
  Object.assign(now, to);
  SPEEDS.delete(now);
}

export function layered(base: LiteFeeling, act: Record<string, number>, out: LiteFeeling) {
  for (const k of F_KEYS) out[k] = base[k];
  out.ramp = base.ramp;
  out.body = base.body;
  out.eyeWide *= act.eyeWide;
  out.eyeTall *= act.eyeTall;
  out.eyeTilt += act.eyeTilt;
  out.eyeSize *= act.eyeSize;
  out.glow *= act.glow;
  out.gazeX += act.gazeX;
  out.gazeY += act.gazeY;
  out.shoulders *= act.shoulders;
  out.sag += act.sag;
  out.lift += act.lift;
  out.nod += act.nod;
  out.roll += act.roll;
  out.lean += act.lean;
  out.fur *= act.fur;
  out.furLength *= act.furLength;
  out.flowPace *= act.flowPace;
  out.flowX *= act.flowPace;
  out.flowY *= act.flowPace;
  out.swirl *= act.flowPace;
  out.hue += act.hue * base.hueTake;
}

export function drifting(colours: number[], clock: number, swing: number, out: number[], turn = 0) {
  for (let i = 0; i < colours.length; i += 3) {
    const n = i / 3;
    const angle = turn + swing * (Math.sin(clock * 0.47 + n * 1.3) + 0.6 * Math.sin(clock * 0.83 + n * 2.9));
    const [r, g, b] = turned([colours[i], colours[i + 1], colours[i + 2]], angle);
    out[i] = r; out[i + 1] = g; out[i + 2] = b;
  }
  return out;
}
