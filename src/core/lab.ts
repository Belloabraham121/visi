// The lab: make new heads, feelings and gestures while the app runs, for a studio
// that tunes them with sliders. Each one joins the same tables the designed ones
// live in, so every incantly can show it. Changing one again redraws it in place.
// No React, no DOM.
import { ACCENTS, ACCENT_NAMES, type AccentName } from "./accents.ts";
import { FEELINGS, FEELING_NAMES, bodyFrom, copyFeeling, type Feeling, type FeelingName } from "./feelings.ts";
import { ON_POINT, PAD_POINTS, padDistance } from "./pad.ts";
import { HEADS, HEAD_NAMES, SAMPLES, type Head, type HeadName } from "./parts/heads.ts";
import type { Pad, Rgb } from "./types.ts";

/** Goes up each time the lab changes something, so a drawn incantly knows to read its feeling again. */
let stamp = 0;
export const labStamp = () => stamp;

// ---------- heads ----------

/** A head as sliders: its size, where it is widest, the curve below and above, and its eyes. */
export type HeadShape = {
  /** Half the head's height and half its widest width, in units. Incantly's heads run 0.09 to 0.19. */
  half: number;
  wide: number;
  /** Height of the widest point, -1 chin to 1 crown. */
  mid: number;
  /** The curve below and above the widest point: 2 is round, more is squarer, nearer 1 is pointed. */
  low: number;
  high: number;
  /** The eyes: centre as shares of the half-width and half height, whole width and height in units, and the outer corner's tilt in degrees. */
  eyes: { x: number; y: number; w: number; h: number; tilt: number };
};

const DEPTH = 1.1;
const FULL_JAW = 1.1;

function widthsFor(s: { half: number; wide: number; mid: number; low: number; high: number }): number[] {
  const out: number[] = [];
  const mid = Math.min(0.95, Math.max(-0.95, s.mid));
  for (let i = 0; i < SAMPLES; i++) {
    const y = -1 + (2 * i) / (SAMPLES - 1);
    const below = y < mid;
    const u = Math.min(1, below ? (mid - y) / (mid + 1) : (y - mid) / (1 - mid));
    const n = Math.max(0.6, below ? s.low : s.high);
    out.push(s.wide * Math.pow(Math.max(0, 1 - Math.pow(u, n)), 1 / n));
  }
  return out;
}

/** Makes or remakes a head. Its turning point sits where Incantly's own heads have theirs: 0.042 plus 0.36 of the half height above the chin. */
export function defineHead(name: string, shape: HeadShape): HeadName {
  const half = Math.min(0.24, Math.max(0.06, shape.half));
  const wide = Math.min(0.24, Math.max(0.06, shape.wide));
  const spec = { half, wide, mid: shape.mid, low: shape.low, high: shape.high };
  const head: Head = {
    name,
    half,
    widths: widthsFor(spec),
    full: widthsFor({ ...spec, low: spec.low + FULL_JAW }),
    wide,
    depth: DEPTH,
    drift: 0,
    pivot: -half + 0.042 + 0.36 * half,
    eyes: {
      x: shape.eyes.x * wide,
      y: shape.eyes.y * half,
      halfWide: shape.eyes.w / 2,
      halfTall: shape.eyes.h / 2,
      tilt: shape.eyes.tilt,
      pill: 1,
      swing: 0,
    },
  };
  (HEADS as Record<string, Head>)[name] = head;
  if (!(HEAD_NAMES as string[]).includes(name)) (HEAD_NAMES as string[]).push(name);
  stamp++;
  return name as HeadName;
}

// ---------- feelings ----------

/** The numbers of a feeling a studio tunes. Anything left out comes from the feeling it starts from. */
export type FeelingTune = Partial<Omit<Feeling, "ramp" | "body">> & {
  /** Head colours from crown to chin, two or more hex strings. */
  head?: readonly string[];
  /** The body's chest, shoulders and base, as hex strings. */
  body?: readonly [string, string, string];
};

const rgb = (hex: string): Rgb => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`incantly: ${hex} is not a colour like #3d7bff`);
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** Six colour stops from crown to chin, spread evenly over the given colours. */
function rampOf(colours: readonly string[], stops: number): number[] {
  const list = colours.map(rgb);
  const out: number[] = [];
  for (let i = 0; i < stops; i++) {
    const t = (i / (stops - 1)) * (list.length - 1);
    const a = list[Math.floor(t)];
    const b = list[Math.min(list.length - 1, Math.floor(t) + 1)];
    const f = t - Math.floor(t);
    out.push(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
  }
  return out;
}

/**
 * Makes or remakes a feeling: the numbers of `from` with the tune laid over them, at a point in the feeling space.
 * A point of its own keeps it pure when it is asked for by name. Points near it blend it in.
 */
export function defineFeeling(name: string, tune: FeelingTune, at: Pad, from: FeelingName = "neutral"): FeelingName {
  // Two feelings at one point cannot both be asked for by name: the first would always win.
  const taken = (FEELING_NAMES as readonly string[]).find((other) => other !== name && padDistance(at, (PAD_POINTS as Record<string, Pad>)[other]) < ON_POINT);
  if (taken) throw new Error(`incantly: ${taken} already sits at that point. Move ${name} a little`);
  const base = copyFeeling(FEELINGS[from] ?? FEELINGS.neutral);
  const { head, body, ...numbers } = tune;
  const next: Feeling = { ...base, ...numbers };
  if (head && head.length >= 2) next.ramp = rampOf(head, base.ramp.length / 3);
  if (body) next.body = bodyFrom(rgb(body[0]), rgb(body[1]), rgb(body[2]));
  const table = FEELINGS as Record<string, Feeling>;
  // Remaking keeps the same object, so a incantly drawing it sees the change.
  if (table[name]) Object.assign(table[name], next);
  else table[name] = next;
  (PAD_POINTS as Record<string, Pad>)[name] = { ...at };
  if (!(FEELING_NAMES as readonly string[]).includes(name)) (FEELING_NAMES as unknown as string[]).push(name);
  stamp++;
  return name as FeelingName;
}

// ---------- gestures ----------

/**
 * A gesture as sliders: a move made `repeats` times, `gap` frames apart (Incantly runs 24 frames a second), each one
 * lifting the head, squashing the body, nodding, rolling and leaning by the given shares of full size.
 */
export type GestureTune = {
  repeats: number;
  gap: number;
  /** How springy each move is: higher is snappier. 2 is slow, 6 is quick. */
  snap: number;
  lift: number;
  squash: number;
  nod: number;
  roll: number;
  lean: number;
  /** Where the eyes go during it, -1 to 1. */
  lookX: number;
  lookY: number;
  /** Each firing goes the other way from the last. */
  alternate: boolean;
};

/** Makes or remakes a gesture. It plays while the figure talks, like Incantly's own. */
export function defineGesture(name: string, tune: GestureTune): AccentName {
  const repeats = Math.max(1, Math.min(6, Math.round(tune.repeats)));
  const gap = Math.max(2, tune.gap);
  const hz = Math.max(1, tune.snap);
  const end = repeats * gap;
  const hops = (amount: number, back = -0.15) => {
    if (amount === 0) return undefined;
    const out: { at: number; to: number; hz: number }[] = [];
    for (let i = 0; i < repeats; i++) {
      out.push({ at: i * gap, to: amount, hz });
      out.push({ at: i * gap + gap / 2, to: amount * back, hz });
    }
    out.push({ at: end, to: 0, hz: Math.max(1.5, hz / 2) });
    return out;
  };
  const hold = (amount: number) => (amount === 0 ? undefined : [{ at: 0, to: amount, hz }, { at: end, to: 0, hz: Math.max(1.5, hz / 2) }]);
  const moves = Object.fromEntries(
    Object.entries({
      lift: hops(tune.lift),
      sag: hops(tune.squash),
      nod: hops(tune.nod),
      roll: hops(tune.roll, -1),
      lean: hold(tune.lean),
      gazeX: hold(tune.lookX),
      gazeY: hold(tune.lookY),
    }).filter(([, v]) => v !== undefined),
  );
  const accent = {
    evokes: "Made in the studio.",
    why: "Made in the studio.",
    when: "Any time.",
    // The eyes, head and body set off a frame apart, as Incantly's own do.
    lag: { eyes: 0, head: 1, body: 2 },
    moves,
    stroke: null,
    beat: null,
    turns: tune.alternate,
    // A call that names no gesture never picks it.
    weight: 0,
    rest: 0,
  };
  (ACCENTS as Record<string, unknown>)[name] = accent;
  if (!(ACCENT_NAMES as readonly string[]).includes(name)) (ACCENT_NAMES as unknown as string[]).push(name);
  stamp++;
  return name as AccentName;
}
