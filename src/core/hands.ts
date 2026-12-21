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
  away: { left: away(1.1), right: away(1.1), motion: "none", means: "no pose: the hands go down, and move with the voice while speaking" },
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
  // The first finger curls round to meet the thumb in a ring; the other three stand up and fan a little.
  ok: { left: away(1.1), right: hand({ x: 1.2, y: 0.05, turn: -15, curl: [0.72, 0.1, 0.12, 0.16], thumb: 0.55, thumbAngle: 55, spread: 0.5, width: 0.72 }), motion: "bob", means: "okay, perfect, all good" },
  peace: { left: away(1.1), right: hand({ x: 1.2, y: 0.08, turn: -8, curl: [0, 0, 1, 1], thumb: 1, thumbAngle: 30, spread: 0.7 }), motion: "bob", means: "peace, hi, two" },
  // Thumb and little finger out, the middle three folded: hang loose.
  shaka: { left: away(1.1), right: hand({ x: 1.2, y: 0.02, turn: -20, curl: [1, 1, 1, 0], thumb: 0, thumbAngle: 85, spread: 0.6 }), motion: "wave", means: "hang loose, no worries" },
  // The thumbs-up fist turned over.
  "thumbs-down": { left: away(1.1), right: hand({ x: 1.15, y: -0.08, turn: 90, curl: FIST, thumb: 0, thumbAngle: 90, spread: 0 }), motion: "bob", means: "no, not good, that is wrong" },
  // Side-on, the first finger and thumb held a little apart: just a little bit.
  "a-little": { left: away(1.1), right: hand({ x: 1.15, y: 0.0, turn: -15, curl: [0.35, 0.85, 0.9, 0.95], thumb: 0.25, thumbAngle: 70, spread: 0, width: 0.55 }), motion: "none", means: "a little bit, almost, so close" },
  // A fist held up by the shoulder: let us do this.
  fist: { left: away(1.1), right: hand({ x: 1.2, y: 0.0, turn: 5, curl: FIST, thumb: 0.9, spread: 0 }), motion: "bob", means: "determined, let us do this, power" },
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

/**
 * The highest a hand reaches, the same for every pose, dance and talking hand: its middle may rise `above` units over
 * the top of the head, and from `soft` units below that it slows, so it comes to rest there rather than stopping dead.
 * 0 puts a raised hand's middle level with the top of the head, its fingers a little over it.
 */
export const HAND_REACH = { above: 0, soft: 0.05 } as const;

/** A hand's height, kept under `ceiling` with a soft stop. */
export function capHeight(y: number, ceiling: number, soft: number = HAND_REACH.soft) {
  const knee = ceiling - soft;
  if (y <= knee || soft <= 0) return Math.min(y, ceiling);
  return knee + soft * (1 - Math.exp(-(y - knee) / soft));
}

// Talking hands: while it speaks with its hands free, they come up and move with the voice. The feeling picks the kind
// of gestures (sharp ones when cross, wide ones when happy, small low ones when sad), each phrase takes the next of its
// kind, every word gives the hands a beat, and a stressed word (emphasis) lifts them, so a cross voice raises a hand.
const low = hand({ x: 1.15, y: -0.3, turn: 15, curl: [0.25, 0.3, 0.35, 0.4], thumb: 0.15, spread: 0.15 });
/** One talking hand's moment: how big the beat of the word is and how strong the stress on it is, each 0 to 1. */
type Beat = { beat: number; stress: number };
const open = ({ beat, stress }: Beat, x = 1.05) => hand({ x, y: -0.12 - 0.045 * beat + 0.08 * stress, turn: -35 - 12 * beat - 10 * stress, curl: [0.12, 0.15, 0.2, 0.25], thumb: 0.15, thumbAngle: 50, spread: 0.35 + 0.3 * beat + 0.2 * stress });
const pinch = ({ beat, stress }: Beat) => hand({ x: 0.95, y: -0.06 - 0.05 * beat + 0.05 * stress, turn: -15 - 8 * beat, curl: [0.6, 0.75, 0.85, 0.9], thumb: 0.75, thumbAngle: 25, spread: 0 });
const chop = ({ beat, stress }: Beat) => hand({ x: 0.85, y: -0.1 - 0.06 * beat + 0.1 * stress, turn: -8, curl: [0.05, 0.05, 0.08, 0.1], thumb: 0.6, thumbAngle: 10, spread: 0, width: 0.55 });
const spread = ({ beat, stress }: Beat) => hand({ x: 1.12, y: -0.05 - 0.04 * beat + 0.12 * stress, turn: -20 - 10 * beat, curl: OPEN, thumb: 0, thumbAngle: 60, spread: 0.7 + 0.3 * beat });
// A raised hand, palm out: hold on, listen, I mean it. A stressed word pushes it higher.
const raised = ({ beat, stress }: Beat) => hand({ x: 1.2, y: 0.12 + 0.04 * beat + 0.14 * stress, turn: -5 - 6 * beat, curl: [0.02, 0.02, 0.05, 0.08], thumb: 0.1, thumbAngle: 45, spread: 0.15 });
// A first finger up, wagging on the words.
const wag = ({ beat, stress }: Beat) => hand({ x: 1.1, y: 0.06 + 0.1 * stress, turn: -14 + 28 * beat, curl: POINT, thumb: 0.8, thumbAngle: 20, spread: 0 });
// A fist that comes down on each word.
const fist = ({ beat, stress }: Beat) => hand({ x: 1.0, y: -0.02 - 0.09 * beat + 0.06 * stress, turn: 10, curl: FIST, thumb: 0.7, spread: 0, back: 1 });
// Both hands up and wide: oh wow, yes.
const up = ({ beat, stress }: Beat) => hand({ x: 1.25, y: 0.14 + 0.03 * beat + 0.1 * stress, turn: -25, curl: OPEN, thumb: 0, thumbAngle: 60, spread: 0.8 });
// Small and low, palms up: a quiet, sorry voice.
const lowOpen = ({ beat }: Beat) => hand({ x: 1.0, y: -0.22 - 0.02 * beat, turn: -55, curl: [0.2, 0.25, 0.3, 0.35], thumb: 0.3, thumbAngle: 40, spread: 0.2, back: 1, width: 0.8 });
// A punch: a fist by the chest that shoots towards the viewer on a stressed word, growing as it comes, knuckles first.
const punch = ({ beat, stress }: Beat) => hand({ x: 0.75 - 0.35 * stress, y: -0.06 + 0.04 * stress - 0.03 * beat, turn: 15 - 10 * stress, size: 1 + 0.45 * stress, curl: FIST, thumb: 0.8, spread: 0, back: 1 });
// The other fist pulled back by the ribs, as a punch goes.
const guard = ({ beat }: Beat) => hand({ x: 0.9, y: -0.14 - 0.02 * beat, turn: 25, size: 0.95, curl: FIST, thumb: 0.8, spread: 0, back: 1 });
const softer = (b: Beat, k: number): Beat => ({ beat: b.beat * k, stress: b.stress * k });
/** Folds a hand towards a fist, `k` from 0 (as it is) to 1 (a fist). */
const folded = (h: HandPose, k: number): HandPose =>
  k <= 0 ? h : { ...h, curl: [h.curl[0] + (1 - h.curl[0]) * k, h.curl[1] + (1 - h.curl[1]) * k, h.curl[2] + (1 - h.curl[2]) * k, h.curl[3] + (1 - h.curl[3]) * k], thumb: h.thumb + (0.8 - h.thumb) * k, spread: h.spread * (1 - k) };

/** The gestures a phrase can take: where both hands are, for the word's beat and stress. */
export const TALK_GESTURES = {
  offer: (b: Beat) => ({ right: open(b), left: open(softer(b, 0.8)) }),
  "explain-right": (b: Beat) => ({ right: open(b, 1.1), left: low }),
  chop: (b: Beat) => ({ right: chop(b), left: chop(softer(b, 0.9)) }),
  "pinch-right": (b: Beat) => ({ right: pinch(b), left: low }),
  "explain-left": (b: Beat) => ({ right: low, left: open(b, 1.1) }),
  spread: (b: Beat) => ({ right: spread(b), left: spread(softer(b, 0.85)) }),
  "raise-hand": (b: Beat) => ({ right: raised(b), left: low }),
  "finger-wag": (b: Beat) => ({ right: wag(b), left: low }),
  "fist-beat": (b: Beat) => ({ right: fist(b), left: chop(softer(b, 0.5)) }),
  "hands-up": (b: Beat) => ({ right: up(b), left: up(softer(b, 0.9)) }),
  "low-open": (b: Beat) => ({ right: lowOpen(b), left: lowOpen(softer(b, 0.8)) }),
  punch: (b: Beat) => ({ right: punch(b), left: guard(b) }),
  "punch-left": (b: Beat) => ({ right: guard(b), left: punch(b) }),
} as const;
export type TalkGestureName = keyof typeof TALK_GESTURES;
export const TALK_GESTURE_NAMES = Object.keys(TALK_GESTURES) as TalkGestureName[];

/** The kinds of talking, by feeling, and the gestures each takes in turn. */
export const TALK_MOODS = {
  cross: ["chop", "punch", "raise-hand", "finger-wag", "fist-beat", "punch-left"],
  happy: ["spread", "offer", "explain-right", "hands-up", "explain-left"],
  low: ["low-open", "explain-right", "low-open", "explain-left"],
  calm: ["offer", "explain-right", "pinch-right", "explain-left"],
} as const satisfies Record<string, readonly TalkGestureName[]>;
export type TalkMood = keyof typeof TALK_MOODS;

/** Which kind of talking a feeling makes. Pleasure, arousal and dominance each run -1 to 1. */
export function talkMood(feel: { pleasure: number; arousal: number; dominance: number }): TalkMood {
  if (feel.pleasure < -0.15 && feel.arousal > 0.2) return "cross";
  if (feel.pleasure > 0.25 && feel.arousal > 0.25) return "happy";
  if (feel.arousal < -0.2 || feel.pleasure < -0.15) return "low";
  return "calm";
}

const NEUTRAL = { pleasure: 0, arousal: 0, dominance: 0 };

/**
 * The talking hands for the nth phrase, at a word's beat and stress, with the feeling just now. Between phrases, while
 * it takes a breath, the hands sink towards rest. The more stirred up the feeling, the bigger every move.
 */
export function talkingHands(phrases: number, beat: number, phrase: number, feel = NEUTRAL, stress = 0) {
  const mood = talkMood(feel);
  const set = TALK_MOODS[mood];
  const n = set.length;
  const name = set[((phrases % n) + n) % n]!;
  const size = Math.min(1.3, Math.max(0.35, 0.65 + 0.55 * feel.arousal));
  const pose = TALK_GESTURES[name]({ beat: Math.min(1, beat * size), stress: Math.min(1, stress * size) });
  // A cross voice clenches: on a stressed word an open hand folds most of the way into a fist, and opens again after.
  const clench = mood === "cross" && name !== "finger-wag" ? Math.min(1, stress * size) * 0.85 : 0;
  const sink = (h: HandPose): HandPose => ({ ...folded(h, clench), y: h.y + (low.y - h.y) * (1 - phrase) * 0.6 });
  return { name, mood, right: sink(pose.right), left: sink(pose.left) };
}
