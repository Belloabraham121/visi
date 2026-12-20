// Dances: the whole figure moves to a beat. Each dance says, at a moment, how far the body sways, the head bobs,
// rolls and lifts, the shoulders drop, and where both hands are and how they are held. No React, no DOM.
import type { HandPose } from "./hands.ts";

export type DanceMove = {
  /** Sideways shift of the shoulders, in units. */
  sway: number;
  /** How far the head is carried across and up, in units. */
  reachX: number;
  reachY: number;
  /** Radians the head rolls to its left, and tips forward. */
  roll: number;
  nod: number;
  /** How far the shoulders drop, in units. Below 0 they lift. */
  sag: number;
  right: HandPose;
  left: HandPose;
};

/** Beats a minute. Every dance keeps the same tempo, so they can follow one another. */
export const DANCE_BPM = 112;

const OPEN = [0, 0, 0, 0] as const;
const FIST = [1, 1, 1, 1] as const;
const POINT = [0, 1, 1, 1] as const;
const hand = (part: Partial<HandPose> & Pick<HandPose, "x" | "y">): HandPose => ({ on: "body", turn: 0, size: 1, curl: OPEN, thumb: 0, thumbAngle: 40, spread: 0.3, show: 1, width: 1, ...part });
const TAU = Math.PI * 2;
const ease = (t: number) => t * t * (3 - 2 * t);
/** A value that holds still between beats and jumps on each, as a robot's moves do. */
const step = (beat: number, values: readonly number[]) => values[Math.floor(beat) % values.length] ?? 0;

type Dance = { means: string; at: (beat: number) => DanceMove };

export const DANCES = {
  // A relaxed sway, a nod on every beat and the fingers snapping low by the hips, one hand then the other.
  groove: {
    means: "a relaxed sway with finger snaps",
    at: (b) => {
      const side = Math.sin((b * TAU) / 2);
      const snapR = Math.max(0, Math.sin(b * Math.PI));
      const snapL = Math.max(0, -Math.sin(b * Math.PI));
      const snap = (s: number) => hand({ x: 1.2, y: -0.2 + 0.05 * s, turn: -10, curl: [0.55 + 0.4 * s, 0.9, 1, 1], thumb: 0.7 + 0.3 * s, thumbAngle: 30, spread: 0.1 });
      return { sway: 0.025 * side, reachX: 0.02 * side, reachY: -0.012 * Math.abs(Math.sin(b * Math.PI)), roll: 0.08 * side, nod: 0.09 * Math.abs(Math.sin(b * Math.PI)), sag: 0, right: snap(snapR), left: snap(snapL) };
    },
  },
  // The disco point: one finger up to the sky, then down across the body, two beats each, with the hips swinging.
  disco: {
    means: "the disco point, up and down",
    at: (b) => {
      const up = Math.floor(b / 2) % 2 === 0;
      const t = ease(Math.min(1, (b % 2) * 2));
      const y = up ? -0.05 + 0.4 * t : 0.35 - 0.5 * t;
      const x = up ? 1.0 + 0.4 * t : 1.4 - 0.9 * t;
      const right = hand({ x, y, turn: up ? -25 : 160, curl: POINT, thumb: 0.8, thumbAngle: 20, spread: 0 });
      const left = hand({ x: 1.15, y: -0.22, turn: 20, curl: FIST, thumb: 0.6, spread: 0 });
      const hip = Math.sin(b * Math.PI);
      return { sway: 0.03 * hip, reachX: (up ? -0.025 : 0.02) * t, reachY: up ? 0.015 * t : -0.01 * t, roll: up ? -0.12 * t : 0.1 * t, nod: up ? -0.08 * t : 0.06 * t, sag: 0, right, left };
    },
  },
  // Stiff moves that jump on each beat and hold: flat hands at right angles, the head turning in steps.
  robot: {
    means: "stiff robot steps",
    at: (b) => {
      const rY = step(b, [-0.05, 0.2, -0.05, -0.25]);
      const lY = step(b, [-0.25, -0.05, 0.2, -0.05]);
      const rT = step(b, [-90, 0, -90, 180]);
      const lT = step(b, [180, -90, 0, -90]);
      const flat = (y: number, turn: number) => hand({ x: 1.25, y, turn, curl: OPEN, thumb: 0.9, thumbAngle: 5, spread: 0 });
      return { sway: step(b, [0, 0.02, 0, -0.02]), reachX: step(b, [0, 0.025, 0, -0.025]), reachY: 0, roll: 0, nod: step(b, [0, 0.06, 0, -0.06]), sag: 0, right: flat(rY, rT), left: flat(lY, lT) };
    },
  },
  // Both hands up, a wave running across from one to the other, the body rolling with it.
  wave: {
    means: "a wave running through the hands and body",
    at: (b) => {
      const ph = (b * TAU) / 4;
      const r = Math.sin(ph);
      const l = Math.sin(ph - 1.6);
      const w = (s: number) => hand({ x: 1.3, y: 0.08 + 0.12 * s, turn: -30 * s, curl: [0.1, 0.1, 0.15, 0.2], thumb: 0.2, spread: 0.5 });
      return { sway: 0.03 * Math.sin(ph - 0.8), reachX: 0.02 * Math.sin(ph - 0.8), reachY: 0.01 * Math.cos(ph), roll: 0.12 * Math.sin(ph - 0.8), nod: 0, sag: 0.01 * Math.sin(ph), right: w(r), left: w(l) };
    },
  },
  // Palms up above the shoulders, pushing up on every beat, with a bounce.
  "raise-the-roof": {
    means: "raise the roof, palms pushing up",
    at: (b) => {
      const push = Math.pow(Math.abs(Math.sin(b * Math.PI)), 0.6);
      const palm = hand({ x: 0.95, y: 0.36 + 0.1 * push, turn: -12, curl: [0.05, 0.05, 0.1, 0.15], thumb: 0.3, thumbAngle: 60, spread: 0.2 });
      return { sway: 0, reachX: 0, reachY: 0.015 * push, roll: 0, nod: -0.05 * push, sag: -0.02 * push, right: palm, left: palm };
    },
  },
  // A fast shoulder shake with jazz hands by the chest.
  shimmy: {
    means: "a fast shoulder shimmy with jazz hands",
    at: (b) => {
      const shake = Math.sin(b * TAU * 2);
      const jazz = (s: number) => hand({ x: 1.0, y: -0.02, turn: -15 + 14 * s, curl: OPEN, thumb: 0, thumbAngle: 70, spread: 1 });
      return { sway: 0.012 * shake, reachX: -0.006 * shake, reachY: 0, roll: 0.03 * shake, nod: 0, sag: 0.008 * Math.abs(shake), right: jazz(shake), left: jazz(-shake) };
    },
  },
  // A bounce on every beat and a clap on the off beat.
  "clap-along": {
    means: "bounce and clap along",
    at: (b) => {
      const t = (b + 0.5) % 1;
      const open = t < 0.3 ? 1 - Math.pow(t / 0.3, 2) : t < 0.38 ? 0 : ease((t - 0.38) / 0.62);
      const c = hand({ x: 0.1 + 0.75 * open, y: -0.1, turn: -8 + 14 * (1 - open), spread: 0.05, thumb: 0.2, thumbAngle: 15, width: 0.62 });
      const bob = Math.abs(Math.sin(b * Math.PI));
      return { sway: 0, reachX: 0, reachY: -0.015 * bob, roll: 0, nod: 0.08 * bob, sag: 0.012 * bob, right: c, left: c };
    },
  },
  // The twist: the body swings one way while the head and hands swing the other.
  twist: {
    means: "the twist",
    at: (b) => {
      const s = Math.sin(b * Math.PI);
      const fist = (o: number) => hand({ x: 1.0 + 0.25 * o, y: -0.18 + 0.03 * o, turn: 30 * o, curl: FIST, thumb: 0.7, spread: 0 });
      return { sway: 0.035 * s, reachX: -0.025 * s, reachY: -0.008 * Math.abs(s), roll: -0.1 * s, nod: 0.04 * Math.abs(s), sag: 0, right: fist(-s), left: fist(s) };
    },
  },
  // The floss: both fists swing across the body together while the hips go the other way.
  floss: {
    means: "the floss, fists swinging across",
    at: (b) => {
      const s = Math.sin(b * Math.PI);
      const fist = (x: number) => hand({ x, y: -0.22, turn: 0, curl: FIST, thumb: 0.7, spread: 0 });
      return { sway: -0.03 * s, reachX: 0.015 * s, reachY: 0, roll: 0.06 * s, nod: 0, sag: 0, right: fist(0.85 - 0.75 * s), left: fist(0.85 + 0.75 * s) };
    },
  },
  // The sprinkler: one hand behind the head, the other arm ticking out in steps and sweeping back.
  sprinkler: {
    means: "the sprinkler, ticking out and sweeping back",
    at: (b) => {
      const phase = b % 4;
      const out = phase < 3 ? Math.floor(phase) / 3 + ease(Math.min(1, (phase % 1) * 4)) / 3 : 1 - ease(phase - 3);
      const head = hand({ x: 0.6, y: 0.26, turn: 70, curl: [0.3, 0.3, 0.35, 0.4], thumb: 0.4, spread: 0.1 });
      const arm = hand({ x: 0.7 + 0.8 * out, y: 0.02 + 0.04 * out, turn: -95, curl: OPEN, thumb: 0.8, thumbAngle: 10, spread: 0 });
      return { sway: 0.02 * (out - 0.5), reachX: 0.025 * (out - 0.5), reachY: 0, roll: -0.1 * (out - 0.5), nod: 0.03 * (phase % 1 < 0.25 ? 1 : 0), sag: 0, right: head, left: arm };
    },
  },
  // Vogue: the hands frame the face in a new shape on every beat and hold it.
  vogue: {
    means: "vogue, framing the face",
    at: (b) => {
      const i = Math.floor(b) % 4;
      const frames = [
        { r: { x: 1.15, y: 0.3, turn: 90 }, l: { x: 1.15, y: 0.3, turn: 90 } },
        { r: { x: 1.1, y: 0.12, turn: 0 }, l: { x: 1.1, y: 0.12, turn: 0 } },
        { r: { x: 1.15, y: 0.32, turn: 90 }, l: { x: 1.1, y: -0.02, turn: 90 } },
        { r: { x: 1.1, y: -0.02, turn: 90 }, l: { x: 1.15, y: 0.32, turn: 90 } },
      ] as const;
      const f = frames[i] ?? frames[0];
      const flat = (p: { x: number; y: number; turn: number }) => hand({ ...p, curl: OPEN, thumb: 0.9, thumbAngle: 5, spread: 0 });
      const tilt = [0, 0.1, -0.1, 0.1][i] ?? 0;
      return { sway: 0, reachX: 0, reachY: 0.01, roll: tilt, nod: -0.04, sag: 0, right: flat(f.r), left: flat(f.l) };
    },
  },
  // The dab: the head drops into one elbow while the other arm shoots up and out, then back, one side then the other.
  dab: {
    means: "the dab, one side then the other",
    at: (b) => {
      const side = Math.floor(b / 2) % 2 === 0 ? 1 : -1;
      const t = b % 2;
      const d = t < 0.25 ? ease(t / 0.25) : t < 1.4 ? 1 : 1 - ease((t - 1.4) / 0.6);
      const up = hand({ x: 0.9 + 0.7 * d, y: -0.1 + 0.42 * d, turn: -60 * d, curl: [0.1, 0.1, 0.15, 0.2], thumb: 0.5, spread: 0.1 });
      const elbow = hand({ x: 0.9 - 1.3 * d, y: -0.1 + 0.3 * d, turn: 60 * d, curl: FIST, thumb: 0.6, spread: 0 });
      const rest = side === 1 ? { right: elbow, left: up } : { right: up, left: elbow };
      return { sway: -0.02 * d * side, reachX: -0.03 * d * side, reachY: -0.02 * d, roll: -0.18 * d * side, nod: 0.2 * d, sag: 0, ...rest };
    },
  },
  // The swim: the hands take turns pulling through the water in front of the chest.
  swim: {
    means: "the swim, hands taking turns",
    at: (b) => {
      const ph = (b * TAU) / 2;
      const stroke = (p: number) => hand({ x: 0.85 + 0.35 * Math.cos(p), y: -0.06 + 0.12 * Math.sin(p), turn: -40 * Math.cos(p), curl: [0.15, 0.1, 0.15, 0.2], thumb: 0.3, spread: 0 });
      return { sway: 0.015 * Math.sin(ph), reachX: 0.015 * Math.sin(ph), reachY: 0.008 * Math.cos(ph * 2), roll: 0.07 * Math.sin(ph), nod: 0.03 * Math.cos(ph * 2), sag: 0, right: stroke(ph), left: stroke(ph + Math.PI) };
    },
  },
  // Hype: a fist punches the air on every beat, the other hand on the hip, with a big bounce.
  hype: {
    means: "hype, a fist pumping the air",
    at: (b) => {
      const t = b % 1;
      const pump = t < 0.2 ? ease(t / 0.2) : 1 - ease((t - 0.2) / 0.8);
      const fist = hand({ x: 1.0 + 0.15 * pump, y: 0.0 + 0.4 * pump, turn: -10, curl: FIST, thumb: 0.7, spread: 0 });
      const hip = hand({ x: 1.15, y: -0.28, turn: 120, curl: [0.5, 0.5, 0.5, 0.5], thumb: 0.3, spread: 0 });
      return { sway: 0, reachX: 0.01 * pump, reachY: 0.02 * pump, roll: -0.05 * pump, nod: -0.1 * pump, sag: -0.015 * pump, right: hip, left: fist };
    },
  },
  // The macarena: eight moves, one a beat: arms out, palms over, hands to the other shoulder, hands behind the head.
  macarena: {
    means: "the macarena, eight moves",
    at: (b) => {
      const i = Math.floor(b) % 8;
      const t = ease(Math.min(1, (b % 1) * 3));
      const spots = [
        { x: 1.35, y: 0.0, turn: -90, thumb: 0.9 },
        { x: 1.35, y: 0.0, turn: -90, thumb: 0.1 },
        { x: -0.45, y: -0.02, turn: 60, thumb: 0.5 },
        { x: 0.55, y: 0.28, turn: 70, thumb: 0.4 },
      ];
      // Each hand takes a move two beats after it came to the last one; the right leads, the left follows a beat behind.
      const at = (k: number) => {
        const now = k < 0 ? -1 : Math.floor(k / 2);
        const before = now - 1;
        const a = before < 0 ? { x: 1.0, y: -0.22, turn: 0, thumb: 0.4 } : spots[before % 4]!;
        const c = now < 0 ? a : spots[now % 4]!;
        const moving = k >= 0 && k % 2 === 0 ? t : 1;
        const mix = (p: number, q: number) => p + (q - p) * moving;
        return hand({ x: mix(a.x, c.x), y: mix(a.y, c.y), turn: mix(a.turn, c.turn), curl: OPEN, thumb: mix(a.thumb, c.thumb), thumbAngle: 15, spread: 0 });
      };
      const hips = i >= 6 ? Math.sin((b % 1) * TAU) : 0;
      return { sway: 0.03 * hips, reachX: -0.015 * hips, reachY: 0, roll: 0.06 * hips, nod: 0.03 * (b % 1 < 0.2 ? 1 : 0), sag: 0, right: at(i), left: at(i - 1) };
    },
  },
  // The hand jive: the hands pat over each other in front of the chest, fast and small.
  "hand-jive": {
    means: "the hand jive, quick pats",
    at: (b) => {
      const top = Math.floor(b * 2) % 2 === 0;
      const t = (b * 2) % 1;
      const hop = Math.sin(t * Math.PI);
      const flat = (high: boolean) => hand({ x: 0.15, y: (high ? -0.04 : -0.12) + 0.03 * hop * (high ? 1 : -1), turn: 88, curl: [0.1, 0.1, 0.1, 0.15], thumb: 0.7, thumbAngle: 5, spread: 0, width: 0.8 });
      return { sway: 0.01 * Math.sin(b * Math.PI), reachX: 0, reachY: -0.008 * hop, roll: 0.04 * Math.sin(b * Math.PI), nod: 0.05 * hop, sag: 0, right: flat(top), left: flat(!top) };
    },
  },
  // The chicken: fists tucked by the shoulders, flapping on every beat, the head pecking forward.
  chicken: {
    means: "the chicken, flapping and pecking",
    at: (b) => {
      const flap = Math.abs(Math.sin(b * Math.PI));
      const wing = hand({ x: 0.95 + 0.25 * flap, y: -0.08 + 0.1 * flap, turn: -20 - 30 * flap, curl: FIST, thumb: 0.7, spread: 0 });
      const peck = Math.max(0, Math.sin(b * TAU));
      return { sway: 0, reachX: 0, reachY: -0.01 * peck, roll: 0, nod: 0.14 * peck, sag: -0.01 * flap, right: wing, left: wing };
    },
  },
  // The carlton: both open hands swing together from side to side at the waist, the head going the other way.
  carlton: {
    means: "the carlton, hands swinging together",
    at: (b) => {
      const s = Math.sin(b * Math.PI);
      const swing = (x: number) => hand({ x, y: -0.22 + 0.06 * Math.abs(s), turn: -30 * s, curl: [0.1, 0.1, 0.15, 0.2], thumb: 0.3, spread: 0.1 });
      return { sway: 0.02 * s, reachX: -0.02 * s, reachY: 0, roll: -0.08 * s, nod: 0, sag: 0, right: swing(0.7 - 0.6 * s), left: swing(0.7 + 0.6 * s) };
    },
  },
  // The cabbage patch: both fists stir a big circle in front of the chest together.
  "cabbage-patch": {
    means: "the cabbage patch, fists stirring",
    at: (b) => {
      const ph = (b * TAU) / 2;
      const cx = 0.25 * Math.cos(ph);
      const cy = -0.08 + 0.07 * Math.sin(ph);
      const fist = (x: number) => hand({ x, y: cy, turn: 20, curl: FIST, thumb: 0.6, spread: 0 });
      return { sway: 0.025 * Math.cos(ph), reachX: 0.015 * Math.cos(ph), reachY: 0.008 * Math.sin(ph), roll: 0.08 * Math.cos(ph), nod: 0.03 * Math.sin(ph), sag: 0, right: fist(0.45 - cx * 2), left: fist(0.45 + cx * 2) };
    },
  },
  // The lasso: one hand spins a rope above the head, the other on the hip, with a little bounce.
  lasso: {
    means: "the lasso, spinning overhead",
    at: (b) => {
      const ph = b * TAU;
      const spin = hand({ x: 0.8 + 0.3 * Math.cos(ph), y: 0.42 + 0.05 * Math.sin(ph), turn: -20 + 25 * Math.cos(ph), curl: POINT, thumb: 0.7, thumbAngle: 20, spread: 0 });
      const hip = hand({ x: 1.15, y: -0.28, turn: 120, curl: [0.5, 0.5, 0.5, 0.5], thumb: 0.3, spread: 0 });
      const bob = Math.abs(Math.sin(b * Math.PI));
      return { sway: 0.01 * Math.cos(ph), reachX: 0, reachY: -0.01 * bob, roll: -0.05, nod: -0.04 + 0.04 * bob, sag: 0, right: spin, left: hip };
    },
  },
  // The conductor: the hands beat a four-count pattern, down, in, out, up, with the head following.
  conductor: {
    means: "the conductor, beating four",
    at: (b) => {
      const i = Math.floor(b) % 4;
      const t = ease(Math.min(1, (b % 1) * 2.5));
      const spots = [
        { x: 0.9, y: 0.25 },
        { x: 0.85, y: -0.15 },
        { x: 0.3, y: -0.05 },
        { x: 1.3, y: -0.05 },
      ];
      const from = spots[(i + 3) % 4]!;
      const to = spots[i]!;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const baton = hand({ x, y, turn: -30, curl: [0.4, 0.6, 0.7, 0.75], thumb: 0.8, thumbAngle: 20, spread: 0 });
      const lead = hand({ x: 1.35, y: 0.0 + 0.05 * Math.sin(b * Math.PI / 2), turn: 70, curl: [0.1, 0.1, 0.15, 0.2], thumb: 0.3, spread: 0.3 });
      return { sway: 0, reachX: 0.01 * (x - 0.9), reachY: 0.01 * y, roll: 0, nod: -0.1 * (y - 0.05), sag: 0, right: baton, left: lead };
    },
  },
  // The bus driver: both hands on a big wheel, turning it one way and then the other.
  "bus-driver": {
    means: "the bus driver, turning the wheel",
    at: (b) => {
      const a = 0.6 * Math.sin((b * Math.PI) / 2);
      // The right hand is on the screen's left. A hand's x is its distance out from the middle on its own side.
      const grip = (ang: number, mirror: 1 | -1) =>
        hand({ x: mirror * 0.85 * Math.cos(ang), y: -0.2 + 0.12 * Math.sin(ang), turn: -mirror * a * 57, curl: [0.75, 0.8, 0.85, 0.9], thumb: 0.8, spread: 0 });
      return { sway: -0.02 * a, reachX: -0.02 * a, reachY: 0, roll: -0.1 * a, nod: 0.03, sag: 0, right: grip(Math.PI * 0.85 + a, -1), left: grip(Math.PI * 0.15 + a, 1) };
    },
  },
  // The concert sway: both hands high in the air, swaying slowly from side to side, two beats each way.
  concert: {
    means: "hands in the air, swaying",
    at: (b) => {
      const s = Math.sin((b * Math.PI) / 2);
      const high = (x: number, turn: number) => hand({ x, y: 0.4 - 0.03 * Math.abs(s), turn, curl: [0.05, 0.05, 0.1, 0.15], thumb: 0.2, spread: 0.6 });
      return { sway: 0.03 * s, reachX: 0.02 * s, reachY: 0.01, roll: 0.12 * s, nod: -0.06, sag: -0.01, right: high(0.95 - 0.35 * s, 25 * s), left: high(0.95 + 0.35 * s, -25 * s) };
    },
  },
  // The monkey: the hands climb a rope above the head, one over the other.
  monkey: {
    means: "the monkey, climbing up",
    at: (b) => {
      const reach = (p: number) => {
        const t = p % 2;
        const up = t < 1 ? ease(t) : 1 - ease(t - 1);
        return hand({ x: 0.45, y: 0.3 + 0.13 * up, turn: 10, curl: [0.55 - 0.45 * up, 0.6 - 0.45 * up, 0.65 - 0.45 * up, 0.7 - 0.45 * up], thumb: 0.5, spread: 0 });
      };
      const s = Math.sin(b * Math.PI);
      return { sway: 0.015 * s, reachX: 0.01 * s, reachY: 0.01, roll: 0.06 * s, nod: -0.05, sag: 0, right: reach(b), left: reach(b + 1) };
    },
  },
} as const satisfies Record<string, Dance>;

export type DanceName = keyof typeof DANCES;
export const DANCE_NAMES = Object.keys(DANCES) as DanceName[];

/** The dance's move at a time in seconds. */
export function danceAt(name: DanceName, seconds: number): DanceMove {
  return DANCES[name].at((seconds * DANCE_BPM) / 60);
}
