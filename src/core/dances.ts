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
} as const satisfies Record<string, Dance>;

export type DanceName = keyof typeof DANCES;
export const DANCE_NAMES = Object.keys(DANCES) as DanceName[];

/** The dance's move at a time in seconds. */
export function danceAt(name: DanceName, seconds: number): DanceMove {
  return DANCES[name].at((seconds * DANCE_BPM) / 60);
}
