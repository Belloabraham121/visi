// Hands: two floating hands with no arms, made of the same glowing stuff as the body. A pose is data: where each
// hand is, how it is turned, and how far each finger curls. The drawn hands ease from pose to pose, and a pose
// may move on its own (a wave, a clap). No React, no DOM.

/** One hand. Left and right are the figure's own, so its right hand is on the viewer's left. */
export type HandPose = {
  /**
   * Where the hand is. On the body: x in shares of the shoulders' half-width, y in units below (−) or above (+)
   * the top of the body. On the head: x and y in shares of the head's half-width and half height, from its middle.
   */
  x: number;
  y: number;
  on: "body" | "head";
  /** Degrees the hand is turned, from fingers up. Positive turns the fingers towards the figure's middle. */
  turn: number;
  /** Its size, 1 is the default. */
  size: number;
  /** How far each finger curls into the palm, 0 straight to 1 a fist: index, middle, ring, little. */
  curl: readonly [number, number, number, number];
  /** How far the thumb curls, and its angle out from the palm in degrees. */
  thumb: number;
  thumbAngle: number;
  /** How far the fingers fan apart, 0 together to 1 spread. */
  spread: number;
  /** 0 hidden, 1 shown. */
  show: number;
  /** How wide the hand looks: 1 the palm faces the viewer, smaller is turned side-on. */
  width: number;
  /**
   * Which side faces the viewer: 0 the palm, 1 the back. A hand held up to wave shows its palm, its thumb towards
   * the figure's middle. A hand making a heart, gripping a wheel or reaching across the body shows its back, and its
   * thumb is on the other side. Left out, the palm.
   */
  back?: number;
};

/** A movement a pose makes on its own while it is held. */
export type HandMotion = "none" | "wave" | "clap" | "count" | "bob" | "write" | "tap";

export type Pose = { left: HandPose; right: HandPose; motion: HandMotion; /** Words a picker or a model can choose by. */ means: string };

const OPEN = [0, 0, 0, 0] as const;
const FIST = [1, 1, 1, 1] as const;
const POINT = [0, 1, 1, 1] as const;
const hand = (part: Partial<HandPose> & Pick<HandPose, "x" | "y">): HandPose => ({
  on: "body",
  turn: 0,
  size: 1,
  curl: OPEN,
  thumb: 0,
  thumbAngle: 40,
  spread: 0.3,
  show: 1,
  width: 1,
  ...part,
});
const away = (x: number): HandPose => hand({ x, y: -0.32, curl: [0.3, 0.35, 0.4, 0.45], thumb: 0.2, spread: 0.1, show: 0 });

export const POSES = {
  // No hands: they fade out by the shoulders.
  away: { left: away(1.1), right: away(1.1), motion: "none", means: "no hands showing" },
  // Relaxed, low by the body.
  rest: { left: hand({ x: 1.15, y: -0.3, turn: 15, curl: [0.25, 0.3, 0.35, 0.4], thumb: 0.15, spread: 0.15 }), right: hand({ x: 1.15, y: -0.3, turn: 15, curl: [0.25, 0.3, 0.35, 0.4], thumb: 0.15, spread: 0.15 }), motion: "none", means: "hands relaxed by the body" },
  wave: { left: away(1.1), right: hand({ x: 1.25, y: 0.12, turn: -15, spread: 0.6, thumbAngle: 55 }), motion: "wave", means: "hello or goodbye" },
  point: { left: away(1.1), right: hand({ x: 1.35, y: 0.02, turn: -80, curl: POINT, thumb: 0.8, thumbAngle: 20, spread: 0 }), motion: "tap", means: "look at this" },
  // The fist turns on its side with the fingers outwards, so the thumb stands straight up.
  "thumbs-up": { left: away(1.1), right: hand({ x: 1.15, y: -0.04, turn: -90, curl: FIST, thumb: 0, thumbAngle: 90, spread: 0 }), motion: "bob", means: "a right answer, well done" },
  // In front of the chest, fingers up, palms turned towards each other. The movement brings them together and apart.
  clap: { left: hand({ x: 0.5, y: -0.11, turn: -8, spread: 0.05, thumb: 0.2, thumbAngle: 15, width: 0.62 }), right: hand({ x: 0.5, y: -0.11, turn: -8, spread: 0.05, thumb: 0.2, thumbAngle: 15, width: 0.62 }), motion: "clap", means: "great work, applause" },
  count: { left: away(1.1), right: hand({ x: 1.2, y: 0.05, turn: -5, curl: FIST, thumb: 1, spread: 0.5 }), motion: "count", means: "step one, two, three" },
  think: { left: away(1.1), right: hand({ on: "head", x: 0.55, y: -1.15, turn: 35, curl: [0.15, 0.7, 0.8, 0.85], thumb: 0.3, thumbAngle: 60, spread: 0.1, back: 1 }), motion: "none", means: "thinking, hand on chin" },
  "palms-up": { left: hand({ x: 1.25, y: -0.12, turn: -70, spread: 0.45, thumbAngle: 40, back: 1, width: 0.8 }), right: hand({ x: 1.25, y: -0.12, turn: -70, spread: 0.45, thumbAngle: 40, back: 1, width: 0.8 }), motion: "bob", means: "it depends, a shrug, what do you think" },
  write: { left: away(1.1), right: hand({ x: 1.05, y: -0.1, turn: -40, curl: [0.55, 0.6, 0.85, 0.9], thumb: 0.6, thumbAngle: 15, spread: 0, back: 1 }), motion: "write", means: "writing or explaining on the board" },
  "cover-mouth": { left: away(1.1), right: hand({ on: "head", x: 0.1, y: -0.55, turn: 85, curl: [0.1, 0.1, 0.15, 0.2], thumb: 0.2, spread: 0.1, back: 1 }), motion: "none", means: "startled, oh no" },
  facepalm: { left: away(1.1), right: hand({ on: "head", x: 0.15, y: 0.15, turn: 160, curl: [0.2, 0.2, 0.25, 0.3], thumb: 0.3, spread: 0.2, size: 1.1, back: 1 }), motion: "none", means: "a small mistake" },
  "your-turn": { left: away(1.1), right: hand({ x: 1.25, y: -0.08, turn: -70, spread: 0.2, thumbAngle: 40, back: 1, width: 0.8 }), motion: "none", means: "over to you, your turn" },
  cheer: { left: hand({ x: 1.3, y: 0.22, turn: 10, curl: FIST, thumb: 0.7, spread: 0 }), right: hand({ x: 1.3, y: 0.22, turn: 10, curl: FIST, thumb: 0.7, spread: 0 }), motion: "bob", means: "yes, we did it" },
} as const satisfies Record<string, Pose>;

/** The shapes a hand can have, with the number the shader knows each by. */
export const HAND_SHAPES = { classic: 0, cartoon: 1, mitten: 2, paw: 3, orb: 4, slender: 5, chunky: 6, star: 7 } as const;
export type HandShapeName = keyof typeof HAND_SHAPES;
export const HAND_SHAPE_NAMES = Object.keys(HAND_SHAPES) as HandShapeName[];

export type PoseName = keyof typeof POSES;
export const POSE_NAMES = Object.keys(POSES) as PoseName[];

/** Adds or replaces a pose, for a studio. */
export function definePose(name: string, pose: Pose): PoseName {
  (POSES as Record<string, Pose>)[name] = pose;
  if (!(POSE_NAMES as string[]).includes(name)) (POSE_NAMES as string[]).push(name);
  return name as PoseName;
}

/** The numbers of one hand, flat, so they can be eased one by one. */
export type HandNumbers = { x: number; y: number; head: number; turn: number; size: number; c0: number; c1: number; c2: number; c3: number; thumb: number; thumbAngle: number; spread: number; show: number; width: number; back: number };
export const numbersOf = (h: HandPose): HandNumbers => ({ x: h.x, y: h.y, head: h.on === "head" ? 1 : 0, turn: h.turn, size: h.size, c0: h.curl[0], c1: h.curl[1], c2: h.curl[2], c3: h.curl[3], thumb: h.thumb, thumbAngle: h.thumbAngle, spread: h.spread, show: h.show, width: h.width ?? 1, back: h.back ?? 0 });

/** Eases `now` towards `to`, a share `rate` of the way per second, and writes into `now`. */
export function easeHand(now: HandNumbers, to: HandNumbers, dt: number, rate = 9) {
  const k = 1 - Math.exp(-rate * dt);
  for (const key of Object.keys(now) as (keyof HandNumbers)[]) now[key] += (to[key] - now[key]) * k;
}

/** What a pose's own movement adds at a moment, for one hand. Side is 1 for the right hand, -1 for the left. */
export function moving(motion: HandMotion, clock: number, side: 1 | -1, out: HandNumbers) {
  switch (motion) {
    case "wave":
      if (side === 1) out.turn += 22 * Math.sin(clock * 8);
      break;
    case "clap": {
      // About two and a half claps a second. The hands snap together fast, touch for a moment with a small
      // squash and lift, and part more slowly, as real hands do.
      const t = (clock * 2.4) % 1;
      const open = t < 0.28 ? 1 - Math.pow(t / 0.28, 2.2) : t < 0.36 ? 0 : (() => {
        const u = (t - 0.36) / 0.64;
        return u * u * (3 - 2 * u);
      })();
      const hit = t >= 0.28 && t < 0.36 ? 1 - Math.abs((t - 0.32) / 0.04) : 0;
      // Apart, each hand is half the shoulders out. Together, the palms just touch in the middle.
      out.x = 0.11 + 0.42 * open;
      // The fingers lean in as the palms meet and open out as they part.
      out.turn += 14 * (1 - open) - 6 * open;
      out.y += 0.012 * hit;
      // On the hit the hands flatten a little more, side-on, as palms pressed together look.
      out.width *= 1 - 0.18 * hit - 0.12 * (1 - open);
      break;
    }
    case "count": {
      if (side !== 1) break;
      // One more finger every 0.7 seconds, five then start again.
      const n = Math.floor(clock / 0.7) % 6;
      out.c0 = n >= 1 ? 0 : 1;
      out.c1 = n >= 2 ? 0 : 1;
      out.c2 = n >= 3 ? 0 : 1;
      out.c3 = n >= 4 ? 0 : 1;
      out.thumb = n >= 5 ? 0 : 1;
      break;
    }
    case "bob":
      out.y += 0.012 * Math.sin(clock * 6);
      break;
    case "write":
      if (side === 1) {
        out.x += 0.08 * Math.sin(clock * 5);
        out.y += 0.01 * Math.sin(clock * 11);
      }
      break;
    case "tap":
      if (side === 1) out.x += 0.05 * Math.max(0, Math.sin(clock * 6));
      break;
    default:
      break;
  }
}

// Talking hands: while it speaks with its hands free, they come up and move with the voice. Each phrase takes
// one of these, in turn, and every loud word gives the hands a small beat: down a little, the fingers opening.
const low = hand({ x: 1.15, y: -0.3, turn: 15, curl: [0.25, 0.3, 0.35, 0.4], thumb: 0.15, spread: 0.15 });
const open = (beat: number, x = 1.05) => hand({ x, y: -0.12 - 0.045 * beat, turn: -35 - 12 * beat, curl: [0.12, 0.15, 0.2, 0.25], thumb: 0.15, thumbAngle: 50, spread: 0.35 + 0.3 * beat });
const pinch = (beat: number) => hand({ x: 0.95, y: -0.06 - 0.05 * beat, turn: -15 - 8 * beat, curl: [0.6, 0.75, 0.85, 0.9], thumb: 0.75, thumbAngle: 25, spread: 0 });
const chop = (beat: number) => hand({ x: 0.85, y: -0.1 - 0.05 * beat, turn: -8, curl: [0.05, 0.05, 0.08, 0.1], thumb: 0.6, thumbAngle: 10, spread: 0, width: 0.55 });
const spread = (beat: number) => hand({ x: 1.12, y: -0.05 - 0.04 * beat, turn: -20 - 10 * beat, curl: OPEN, thumb: 0, thumbAngle: 60, spread: 0.7 + 0.3 * beat });

/** The gestures a phrase can take: where both hands are, for a beat from 0 (between words) to 1 (a loud word). */
export const TALK_GESTURES = {
  offer: (beat: number) => ({ right: open(beat), left: open(beat * 0.8) }),
  "explain-right": (beat: number) => ({ right: open(beat, 1.1), left: low }),
  chop: (beat: number) => ({ right: chop(beat), left: chop(beat * 0.9) }),
  "pinch-right": (beat: number) => ({ right: pinch(beat), left: low }),
  "explain-left": (beat: number) => ({ right: low, left: open(beat, 1.1) }),
  spread: (beat: number) => ({ right: spread(beat), left: spread(beat * 0.85) }),
} as const;
export type TalkGestureName = keyof typeof TALK_GESTURES;
export const TALK_GESTURE_NAMES = Object.keys(TALK_GESTURES) as TalkGestureName[];

/** The talking hands for the nth phrase at a beat. Between phrases, while it takes a breath, the hands sink towards rest. */
export function talkingHands(phrases: number, beat: number, phrase: number) {
  const n = TALK_GESTURE_NAMES.length;
  const name = TALK_GESTURE_NAMES[((phrases % n) + n) % n]!;
  const pose = TALK_GESTURES[name](beat);
  const sink = (h: HandPose): HandPose => ({ ...h, y: h.y + (low.y - h.y) * (1 - phrase) * 0.6 });
  return { name, right: sink(pose.right), left: sink(pose.left) };
}
