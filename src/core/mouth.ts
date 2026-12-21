// The mouth: its shape from the feeling and how open it is from the voice. No React, no DOM.
import type { Pad } from "./types.ts";

/** How the mouth is drawn. Each number runs 0 to 1, except curve, -1 (a frown) to 1 (a smile). */
export type MouthShape = {
  /** How open: 0 a line, 1 wide open. */
  open: number;
  /** -1 the corners down, 0 straight, 1 a smile. */
  curve: number;
  /** 1 a round "o", as when startled. */
  round: number;
  /** The short lines at the corners where a smiling cheek lifts. */
  lines: number;
  /** A tight, pressed mouth, as when cross: it opens less. */
  press: number;
  /** How far a word stretches a line mouth wider, 0 to 1. */
  stretch: number;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** How the mouth talks. "open" (the default) is a line at rest and opens with the sound while talking; "line" does not open with the words. */
export const MOUTH_STYLES = ["line", "open"] as const;
export type MouthStyle = (typeof MOUTH_STYLES)[number];

/**
 * The mouth a feeling makes, with the voice's beat (0 between words, 1 on a loud one).
 * Happy smiles and shows the cheek lines; sad turns the corners down; startled makes an "o"; cross presses it thin.
 * As a "line" it does not open with the words: on each word it stretches a little and its smile or frown deepens, then
 * settles. Only a startled face keeps a small "o".
 * As "open" it is a line at rest (an "o" stays a small "o") and while talking opens as far as the sound is loud, so it follows each syllable.
 */
export function mouthGoal(feel: Pad, beat: number, style: MouthStyle = "open"): MouthShape {
  const open = openGoal(feel, beat);
  if (style === "open") return open;
  const b = clamp01(beat);
  // A word bends the line a little further the way the feeling already bends it, and a level line into a small smile.
  const bend = open.curve >= -0.05 ? 1 : -1;
  const curve = Math.max(-1, Math.min(1, open.curve + 0.35 * b * bend));
  // Only the "o" keeps a little opening, so it still reads as a round mouth.
  return { open: 0.45 * open.round, curve, round: open.round, lines: Math.max(open.lines, smooth(0.35, 0.85, curve) * (1 - open.round)), press: open.press, stretch: b * (1 - open.round) };
}

function openGoal(feel: Pad, beat: number): MouthShape {
  const { pleasure, arousal, dominance } = feel;
  const curve = Math.max(-1, Math.min(1, 0.95 * pleasure + 0.08));
  const round = clamp01((arousal - 0.35) * 1.6) * clamp01(-dominance * 1.3) * (pleasure > 0.5 ? 0.55 : 1);
  const press = clamp01(-pleasure) * clamp01(arousal + 0.2) * clamp01(dominance + 0.6);
  const lines = smooth(0.35, 0.85, curve) * (1 - round);
  // At rest the mouth is shut, a line; only a surprised "o" stays a little open.
  // Talking, it opens with the sound: a loud syllable wide, a soft one a little, a pressed mouth less.
  const rest = 0.45 * round;
  const b = clamp01(beat);
  const open = clamp01(rest + Math.pow(b, 0.75) * (1.0 - 0.45 * press));
  return { open, curve, round, lines, press, stretch: 0 };
}
