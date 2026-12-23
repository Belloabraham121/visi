// A incantly: its state as one plain JSON object, and the calls that change it.
// Three channels. The resting mood holds. A feeling plays over it and can
// return to it. Activity is what it is doing, apart from how it feels.
// An accent, the voice's loudness and the length of a change of feeling are
// kept beside the state. They last one move or change many times a second. No React, no DOM.
import { ACCENT_NAMES, canAccent, type AccentAsk, type AccentName } from "./accents.ts";
import { ACTIVITY_NAMES, type Activity } from "./activities.ts";
import { feelingsWith, type Colours } from "./colours.ts";
import { SPIKINESS, WORK_WAIT } from "./data.ts";
import { EASED, type Feeling, type FeelingName } from "./feelings.ts";
import { PAD_POINTS, padFor } from "./pad.ts";
import { BODIES, type BodyName } from "./parts/bodies.ts";
import { FIGURES, allowed, type Character, type FigureName, type Pair } from "./parts/figure.ts";
import { HEADS, type HeadName } from "./parts/heads.ts";
import type { Pad, Vec } from "./types.ts";
import { HAND_SHAPE_NAMES, POSE_NAMES, type HandShapeName, type PoseName } from "./hands.ts";
import { BALL_DEFAULT, BALL_MOTION_NAMES, BALL_SHAPE_NAMES, BALL_SURFACE_NAMES, type BallLook } from "./balls.ts";
import { MOUTH_STYLES, type MouthStyle } from "./mouth.ts";
import { DANCE_NAMES, ROUTINES, checkRoutine, type DanceName, type Routine, type RoutineName } from "./dances.ts";

export type Form = "figure" | "ball";

/** Everything about a incantly, as JSON. It can cross a websocket or sit in a database. */
export type IncantlyState = {
  head: HeadName;
  body: BodyName;
  /** The feeling it rests in and returns to after a held feeling. */
  restingMood: Pad;
  /** The feeling playing over the resting mood, or null. `until` is when it returns to the resting mood, in milliseconds since 1970, or null to stay. */
  feeling: (Pad & { until: number | null }) | null;
  activity: Activity;
  form: Form;
  /** How tall the spikes stand on the figure and on the ball, 0 to 1. */
  spikiness: number;
  /** What the hands are doing: a pose's name. "away" shows none. */
  hands: PoseName;
  /** When a pose held for a while drops back to away, in milliseconds since 1970, or null for a pose that stays. */
  handsUntil: number | null;
  /** Where the pointing hand points, -1 to 1 each way from the figure's middle, or null for the pose's own place. */
  pointAt: Vec | null;
  /** The hands' shape: classic, cartoon, mitten, paw, orb, slender, chunky or star. */
  handShape: HandShapeName;
  /** The ball it folds into while working: its shape, surface and motion. */
  ball: BallLook;
  /** A dance it is doing, or null. While it dances, the dance moves the hands. */
  dance: DanceName | null;
  /** A routine it is doing (dances one after another, looping), or null. */
  routine: Routine | null;
  /** Whether the hands come up and move with the voice while it speaks with no pose, dance or pointing. On at the start. */
  talkingHands: boolean;
  /** Whether the face has a mouth. It opens with the voice and smiles or frowns with the feeling. On at the start. */
  mouth: boolean;
  /** How the mouth talks: "open" is a line at rest and opens with the sound while talking; "line" never opens with the words (a startled face still shows a small "o"). "open" at the start. */
  mouthStyle: MouthStyle;
};

/** A set of changes made as one. A part left out stays as it is. */
export type Preset = {
  /** The feeling to play over the resting mood: a name or a point. */
  feeling?: FeelingName | Pad;
  /** Seconds the feeling plays before it returns to the resting mood. It needs a feeling. */
  hold?: number;
  activity?: Activity;
  /** How tall the spikes stand, 0 to 1. */
  spikiness?: number;
  figure?: FigureName;
  head?: HeadName;
  body?: BodyName;
};

/** A figure, a head and a body, or a figure with `head` or `body` replacing that part of it. `Name` is the names of its presets. */
export type IncantlyOptions<Name extends string = never> = Character & {
  /** The feeling it rests in and returns to after a held feeling: a name or a point. Neutral when left out. */
  restingMood?: FeelingName | Pad;
  /** Working gathers the figure into the ball, once it has gone on for a moment. On when left out. */
  ballWhileWorking?: boolean;
  /** How tall the spikes stand, 0 to 1. */
  spikiness?: number;
  /** The head and eyes follow the pointer. On when left out. Off, they rest facing front. */
  followPointer?: boolean;
  /** Changes to the feelings' colours. A feeling's own colours come first, then the turn, then the tint. */
  colours?: Colours;
  /** Presets by name, for `load`. Each is checked when the incantly is made. */
  presets?: Record<Name, Preset>;
};

export type IncantlyStore<Name extends string = never> = {
  /** The state as it is now. A new object after every change. */
  readonly state: IncantlyState;
  /** Calls `listener` after every change. Returns the call that stops it. */
  subscribe: (listener: () => void) => () => void;
  /**
   * Play a named feeling or a point. Pass null to return to the resting mood.
   */
  feel: (feeling: FeelingName | Pad | null, options?: {
    /** Seconds from this call until the return to the resting mood begins. */
    hold?: number;
    /** Seconds to ease into the feeling, from 0.2 to 2. Defaults to 0.7. */
    over?: number;
    /** Gradually quiet repeated bouncing, trembling and eye darts after the transition. Off by default. */
    settleMotion?: boolean;
  }) => void;
  /** Changes the feeling it rests in. */
  setRestingMood: (mood: FeelingName | Pad) => void;
  /** Each sets the activity. A call that sets the activity it already has is dropped. */
  idle: () => void;
  listen: () => void;
  think: () => void;
  speak: () => void;
  /** Running a tool or searching. The ball shows once it has lasted `WORK_WAIT` seconds. */
  work: () => void;
  /** Reading a page or a source: the eyes go down and drift across. */
  read: () => void;
  /** Looking for something: the eyes swing out and the colours swirl. */
  search: () => void;
  /** Talking through a step, as speaking, with the eyes to one side. Gestures play. */
  explain: () => void;
  /** Cheering the learner on, leaning close. Gestures play. */
  encourage: () => void;
  /** Bright and fast, after a win. Gestures play. */
  celebrate: () => void;
  /** Sets any activity by name. Throws for an unknown name. */
  doing: (activity: Activity) => void;
  /** Puts the hands in a pose: wave, point, thumbs-up, clap and more. "away" hides them. With `hold`, the pose lasts that many seconds and then eases back to away. */
  hands: (pose: PoseName, options?: { hold?: number }) => void;
  /** Points a hand towards a place, -1 to 1 each way from the figure's middle (positive is right and up). Null puts the hands away. */
  point: (at: Vec | null) => void;
  /** Changes the hands' shape. */
  handShape: (shape: HandShapeName) => void;
  /** Changes the ball's look. Parts left out stay. */
  setBall: (look: Partial<BallLook>) => void;
  /** Starts a dance, or stops dancing with null. */
  dance: (name: DanceName | null) => void;
  /** Starts a routine, by name or as a list of dances and beats, or stops it with null. It loops. */
  routine: (routine: RoutineName | Routine | null) => void;
  /** Turns the talking hands on or off. */
  talkingHands: (on: boolean) => void;
  /** Shows or hides the mouth. */
  mouth: (on: boolean) => void;
  /** Sets how the mouth talks: "line" or "open". */
  mouthStyle: (style: MouthStyle) => void;
  /**
   * While speaking, ask for any accent or leave out the kind to let Incantly pick.
   * While listening, ask for `soft-nod`, `tilt`, `shake` or `glance` by name.
   * Accents only show on the figure. Changing activity cancels pending accents.
   * Throws for an unknown kind or a wrong setting.
   */
  accent: (kind?: AccentName, settings?: AccentSettings) => void;
  /** When the ball booked for working is due, in milliseconds since 1970, or null when none is booked. Pass it to load() as ballDue to keep it in another store. */
  ballDue: () => number | null;
  /**
   * Says how loud the voice is just now, from 0 to 1. The app measures it and calls this as the sound plays. The figure moves with it on every word while speaking.
   * Null hands the voice back to the figure, which moves to a rhythm of its own while speaking. Every change of activity does the same.
   * It is not part of `state` and calls no listener.
   */
  voice: (level: number | null) => void;
  /** Switches between the figure and the ball by hand. */
  form: (form: Form) => void;
  /** Changes the character: a figure, a head, a body, or a figure with one part replaced. Parts left out stay. The feeling stays. Throws when the pair is not allowed. */
  character: (character: { figure?: FigureName; head?: HeadName; body?: BodyName }) => void;
  /** Changes how tall the spikes stand, 0 to 1. */
  setSpikiness: (spikiness: number) => void;
  /** Updates the feelings' colours in place without recreating the WebGL context. */
  setColours: (colours: Colours | undefined) => void;
  /** Makes a set of changes as one change: a preset's name, an object of the same shape, or a whole state read from `state`. Throws for an unknown name or a wrong part. */
  load: (preset: Name | Preset | IncantlyState) => void;
};

/** What a call to `accent` may set for that one accent. `size` and `speed` multiply the accent's own, on top of the feeling's. At speed 2 it lasts half as long. `side` is the way a sideways move goes, from the viewer. Left out, each one goes the other way from the last. */
export type AccentSettings = {
  /** From 0 to 3. At 0 nothing shows. */
  size?: number;
  /** From 0.25 to 4. */
  speed?: number;
  side?: "left" | "right";
  /**
   * Seconds until the main movement starts, up to 2. The accent uses that time for its wind-up.
   * Leave it out to start the main movement at once.
   */
  lead?: number;
};
/** The largest an accent's `size` may be. */
const SIZE_MOST = 3;
/** The longest an accent's `lead` may be, in seconds. */
const LEAD_MOST = 2;
const SETTINGS = ["size", "speed", "side", "lead"];

/**
 * What the render loop reads about a incantly that is not in its state. `live` is what lasts one move or changes many times
 * a second: the voice's loudness or null, the seconds the change of feeling under way takes, and who is told of each accent asked for.
 */
export type Made = {
  followPointer: boolean;
  feelings: Record<FeelingName, Feeling>;
  /** The colours option it was made with, so the feelings can be made again when the lab changes one. */
  colours: Colours | undefined;
  /** Incremented whenever `setColours` updates the palette in place. */
  coloursVersion: number;
  live: {
    voice: number | null;
    over: number;
    settleAt: number | null;
    turn: number;
    asked: Set<(ask: AccentAsk) => void>;
  };
};
const MADE = new WeakMap<object, Made>();
/** How a incantly was made. Undefined for a plain object with a state. */
export const madeOf = (incantly: object): Made | undefined => MADE.get(incantly);

const unit = (value: number) => Math.min(1, Math.max(0, value));

/** The head and body a character asks for. A part left out comes from the figure, then from `now`. Throws when a part is missing, a name is unknown or the pair is not allowed. */
function pairFor(asked: { figure?: FigureName; head?: HeadName; body?: BodyName }, now?: Pair): Pair {
  if (asked.figure !== undefined && !(asked.figure in FIGURES)) throw new Error(`incantly: no figure named "${asked.figure}"`);
  const named = asked.figure === undefined ? undefined : FIGURES[asked.figure];
  const head = asked.head ?? named?.head ?? now?.head;
  const body = asked.body ?? named?.body ?? now?.body;
  if (head === undefined || body === undefined) throw new Error("incantly: createIncantly needs a figure, or a head and a body");
  if (!(head in HEADS)) throw new Error(`incantly: no head named "${head}"`);
  if (!(body in BODIES)) throw new Error(`incantly: no body named "${body}"`);
  if (!allowed(head, body)) throw new Error(`incantly: ${clash(head, body)}`);
  return { head, body };
}

const clash = (head: string, body: string) => `the ${head} head cannot sit on the ${body} body: its neck is too wide to end inside that head`;
const own = (table: object, name: unknown): boolean => typeof name === "string" && Object.prototype.hasOwnProperty.call(table, name);
const shown = (value: unknown) => (typeof value === "string" ? `"${value}"` : String(value));

/** What `load` takes as an object: a preset's parts, and the parts only a whole state has. */
type Loadable = Omit<Preset, "feeling"> & {
  feeling?: FeelingName | Pad | (Pad & { until: number | null }) | null;
  restingMood?: FeelingName | Pad;
  form?: Form;
  hands?: PoseName;
  handsUntil?: number | null;
  pointAt?: Vec | null;
  handShape?: HandShapeName;
  ballDue?: number | null;
  ball?: Partial<BallLook>;
  dance?: DanceName | null;
  routine?: Routine | null;
  talkingHands?: boolean;
  mouth?: boolean;
  mouthStyle?: MouthStyle;
};
const PARTS = ["feeling", "hold", "activity", "spikiness", "figure", "head", "body", "restingMood", "form", "hands", "pointAt", "handShape", "ball", "dance", "routine", "talkingHands", "mouth", "mouthStyle", "handsUntil", "ballDue"];

/** Throws when a preset or a state cannot be loaded. `where` names it in the error. A head or a body given alone is checked against the other part when it is loaded. */
function check(asked: unknown, where: string): asserts asked is Loadable {
  if (asked === null || typeof asked !== "object" || Array.isArray(asked)) throw new Error(`incantly: ${where} must be an object`);
  const wrong = (problem: string) => new Error(`incantly: in ${where}, ${problem}`);
  const given = asked as Record<string, unknown>;
  for (const part of Object.keys(given)) if (!PARTS.includes(part)) throw wrong(`there is no part named "${part}"`);
  const feeling = (part: string, value: unknown) => {
    if (typeof value === "string") {
      if (!own(PAD_POINTS, value)) throw wrong(`no feeling named "${value}"`);
      return;
    }
    const point = value as Record<string, unknown> | null;
    const numbers = point !== null && typeof point === "object" && [point.pleasure, point.arousal, point.dominance].every((axis) => typeof axis === "number" && Number.isFinite(axis));
    if (!numbers) throw wrong(`${part} must be a feeling's name or a point in pleasure, arousal and dominance`);
    if (point.until !== undefined && point.until !== null && !(typeof point.until === "number" && Number.isFinite(point.until))) throw wrong(`${part}.until is ${shown(point.until)}. It must be a time in milliseconds or null`);
  };
  if (given.feeling !== undefined && given.feeling !== null) feeling("feeling", given.feeling);
  if (given.restingMood !== undefined) feeling("restingMood", given.restingMood);
  const { hold, activity, spikiness, form, figure, head, body } = given;
  if (hold !== undefined) {
    if (!(typeof hold === "number" && Number.isFinite(hold) && hold >= 0)) throw wrong(`hold is ${shown(hold)}. It must be a number of seconds, 0 or more`);
    if (given.feeling === undefined || given.feeling === null) throw wrong("hold needs a feeling to hold");
  }
  if (activity !== undefined && !(ACTIVITY_NAMES as readonly unknown[]).includes(activity)) throw wrong(`no activity named ${shown(activity)}`);
  if (spikiness !== undefined && !(typeof spikiness === "number" && Number.isFinite(spikiness))) throw wrong(`spikiness is ${shown(spikiness)}. It must be a number`);
  if (form !== undefined && form !== "figure" && form !== "ball") throw wrong(`no form named ${shown(form)}`);
  if (figure !== undefined && !own(FIGURES, figure)) throw wrong(`no figure named ${shown(figure)}`);
  if (head !== undefined && !own(HEADS, head)) throw wrong(`no head named ${shown(head)}`);
  if (body !== undefined && !own(BODIES, body)) throw wrong(`no body named ${shown(body)}`);
  const { hands, pointAt, handShape, ball, dance, routine, talkingHands, mouth, mouthStyle } = given;
  if (given.handsUntil !== undefined && given.handsUntil !== null && !(typeof given.handsUntil === "number" && Number.isFinite(given.handsUntil))) throw wrong("handsUntil must be a time in milliseconds or null");
  if (hands !== undefined && !(POSE_NAMES as readonly unknown[]).includes(hands)) throw wrong(`no hand pose named ${shown(hands)}`);
  if (pointAt !== undefined && pointAt !== null) {
  if (given.ballDue !== undefined && given.ballDue !== null && !(typeof given.ballDue === "number" && Number.isFinite(given.ballDue))) throw wrong("ballDue must be a time in milliseconds or null");
    const at = pointAt as Record<string, unknown>;
    if (typeof at !== "object" || !Number.isFinite(at.x) || !Number.isFinite(at.y)) throw wrong("pointAt must be { x, y } or null");
  }
  if (handShape !== undefined && !(HAND_SHAPE_NAMES as readonly unknown[]).includes(handShape)) throw wrong(`no hand shape named ${shown(handShape)}`);
  if (ball !== undefined) {
    if (ball === null || typeof ball !== "object" || Array.isArray(ball)) throw wrong("ball must be an object with any of shape, surface and motion");
    const b = ball as Record<string, unknown>;
    if (b.shape !== undefined && !(BALL_SHAPE_NAMES as readonly unknown[]).includes(b.shape)) throw wrong(`no ball shape named ${shown(b.shape)}`);
    if (b.surface !== undefined && !(BALL_SURFACE_NAMES as readonly unknown[]).includes(b.surface)) throw wrong(`no ball surface named ${shown(b.surface)}`);
    if (b.motion !== undefined && !(BALL_MOTION_NAMES as readonly unknown[]).includes(b.motion)) throw wrong(`no ball motion named ${shown(b.motion)}`);
  }
  if (dance !== undefined && dance !== null && !(DANCE_NAMES as readonly unknown[]).includes(dance)) throw wrong(`no dance named ${shown(dance)}`);
  if (routine !== undefined && routine !== null) {
    try {
      checkRoutine(routine as Routine);
    } catch (error) {
      throw wrong(`routine: ${(error as Error).message.replace(/^incantly: /, "")}`);
    }
  }
  if (talkingHands !== undefined && typeof talkingHands !== "boolean") throw wrong("talkingHands must be true or false");
  if (mouth !== undefined && typeof mouth !== "boolean") throw wrong("mouth must be true or false");
  if (mouthStyle !== undefined && !(MOUTH_STYLES as readonly unknown[]).includes(mouthStyle)) throw wrong(`no mouth style named ${shown(mouthStyle)}`);
  const named = figure === undefined ? undefined : FIGURES[figure as FigureName];
  const pair = { head: (head ?? named?.head) as HeadName | undefined, body: (body ?? named?.body) as BodyName | undefined };
  if (pair.head !== undefined && pair.body !== undefined && !allowed(pair.head, pair.body)) throw wrong(clash(pair.head, pair.body));
}

/** The resting mood as a point. Neutral when it is left out. */
function restingFor(mood: FeelingName | Pad | undefined): Pad {
  return padFor(mood ?? "neutral");
}

export function createIncantly<Name extends string = never>(options: IncantlyOptions<Name>): IncantlyStore<Name> {
  // A call from plain JavaScript can leave the options out.
  const pair = pairFor(options ?? {});
  const balls = options.ballWhileWorking ?? true;
  const feelings = feelingsWith(options.colours);
  const presets: Record<string, Loadable> = {};
  if (options.presets !== undefined) {
    if (options.presets === null || typeof options.presets !== "object" || Array.isArray(options.presets)) throw new Error("incantly: presets must be an object of presets by name");
    for (const [name, preset] of Object.entries(options.presets)) {
      check(preset, `preset "${name}"`);
      presets[name] = { ...preset };
    }
  }
  let state: IncantlyState = {
    head: pair.head,
    body: pair.body,
    restingMood: restingFor(options?.restingMood),
    feeling: null,
    activity: "idle",
    form: "figure",
    spikiness: unit(options.spikiness ?? SPIKINESS),
    hands: "away",
    handsUntil: null,
    pointAt: null,
    handShape: "classic",
    ball: { ...BALL_DEFAULT },
    dance: null,
    routine: null,
    talkingHands: true,
    mouth: true,
    mouthStyle: "open",
  };
  const listeners = new Set<() => void>();
  let returning: ReturnType<typeof setTimeout> | null = null;
  // A pose given for a while: when it ends the hands ease back down.
  let lowering: ReturnType<typeof setTimeout> | null = null;
  /** Books the drop back to away for a pose held until a time, or calls it off with null. */
  const lowerAt = (until: number | null, pose: PoseName | null) => {
    if (lowering) clearTimeout(lowering);
    lowering = null;
    if (until === null || pose === null) return;
    lowering = setTimeout(() => {
      lowering = null;
      if (state.hands === pose && state.pointAt === null) change({ hands: "away", handsUntil: null });
    }, Math.max(0, until - Date.now()));
  };
  const live: Made["live"] = { voice: null, over: EASED.over, settleAt: null, turn: 0, asked: new Set() };

  /** Makes a change. `over` is the seconds a change of feeling takes from here on. */
  const change = (next: Partial<IncantlyState>, over: number = EASED.over, settleMotion = false) => {
    // Track even a brief interruption between frames. Each canvas discards the previous turn's accents.
    if (next.activity !== undefined && next.activity !== state.activity) {
      live.voice = null;
      live.turn++;
    }
    // A resting mood only changes the visible feeling when nothing is playing over it.
    if (next.feeling !== undefined || (next.restingMood !== undefined && state.feeling === null)) {
      live.over = over;
      // A second view mounted later joins the same part of the gesture.
      live.settleAt = settleMotion && next.feeling ? Date.now() + over * 1000 : null;
    }
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  let gathering: ReturnType<typeof setTimeout> | null = null;
  // When the booked ball is due, in milliseconds since 1970, or null when none is booked.
  let gatherDue: number | null = null;
  /** Calls off a booked ball. */
  const cancelGather = () => {
    if (gathering) clearTimeout(gathering);
    gathering = null;
    gatherDue = null;
  };
  /** Books the ball for a time. */
  const bookGather = (due: number) => {
    cancelGather();
    gatherDue = due;
    gathering = setTimeout(() => {
      gathering = null;
      gatherDue = null;
      change({ form: "ball" });
    }, Math.max(0, due - Date.now()));
  };
  /** The change that sets an activity. It books the ball for working, and leaving working brings the figure back. */
  const acting = (activity: Activity): Partial<IncantlyState> => {
    cancelGather();
    if (!balls) return { activity };
    if (activity === "working") {
      // The ball comes after a wait. A quick tool call would begin the melt and reverse it.
      if (state.form !== "ball") bookGather(Date.now() + WORK_WAIT * 1000);
      return { activity };
    }
    return { activity, form: state.activity === "working" ? "figure" : state.form };
  };
  const act = (activity: Activity) => {
    // A call that changes nothing is dropped. A stream can call `speak()` on every word, and the wait before the ball keeps running.
    if (activity !== state.activity) change(acting(activity));
  };
  /** The change that plays a feeling until a time, or for good when `until` is null. It books the return to the resting mood. A null feeling returns at once. */
  const playing = (feeling: FeelingName | Pad | null, until: number | null): Partial<IncantlyState> => {
    if (returning) clearTimeout(returning);
    returning = null;
    if (feeling === null) return { feeling: null };
    if (until !== null) {
      returning = setTimeout(() => {
        returning = null;
        change({ feeling: null });
      }, Math.max(0, until - Date.now()));
    }
    return { feeling: { ...padFor(feeling), until } };
  };

  const made: Made = { followPointer: options.followPointer ?? true, feelings, colours: options.colours, coloursVersion: 0, live };

  const incantly: IncantlyStore<Name> = {
    get state() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    feel(feeling, held) {
      const { hold, over, settleMotion } = held ?? {};
      if (over !== undefined && !(typeof over === "number" && Number.isFinite(over))) throw new Error(`incantly: in feel(), over is ${shown(over)}. It must be a number of seconds`);
      if (settleMotion !== undefined && typeof settleMotion !== "boolean") throw new Error("incantly: in feel(), settleMotion must be true or false");
      const duration = over === undefined ? EASED.over : Math.min(EASED.most, Math.max(EASED.least, over));
      change(playing(feeling, hold === undefined ? null : Date.now() + hold * 1000), duration, settleMotion);
    },
    setRestingMood(mood) {
      change({ restingMood: padFor(mood) });
    },
    idle: () => act("idle"),
    listen: () => act("listening"),
    think: () => act("thinking"),
    speak: () => act("speaking"),
    work: () => act("working"),
    read: () => act("reading"),
    search: () => act("searching"),
    explain: () => act("explaining"),
    encourage: () => act("encouraging"),
    celebrate: () => act("celebrating"),
    hands(pose, options) {
      if (!(POSE_NAMES as readonly unknown[]).includes(pose)) throw new Error(`incantly: no hand pose named ${shown(pose)}. The poses are ${POSE_NAMES.join(", ")}`);
      const hold = options?.hold;
      if (hold !== undefined && !(typeof hold === "number" && Number.isFinite(hold) && hold >= 0)) throw new Error(`incantly: in hands(), hold is ${shown(hold)}. It must be a number of seconds, 0 or more`);
      const until = hold !== undefined && pose !== "away" ? Date.now() + hold * 1000 : null;
      lowerAt(until, pose);
      if (pose !== state.hands || state.pointAt !== null || until !== state.handsUntil) change({ hands: pose, pointAt: null, handsUntil: until });
    },
    dance(name) {
      if (name !== null && !(DANCE_NAMES as readonly unknown[]).includes(name)) throw new Error(`incantly: no dance named ${shown(name)}. The dances are ${DANCE_NAMES.join(", ")}`);
      // Dancing needs the figure: a ball comes back out, and a ball booked for working is called off.
      const out = name !== null && (state.form === "ball" || gathering !== null);
      if (name !== null) cancelGather();
      if (name !== state.dance || state.routine !== null || out) change({ dance: name, routine: null, ...(out ? { form: "figure" as const } : {}) });
    },
    talkingHands(on) {
      if (typeof on !== "boolean") throw new Error(`incantly: talkingHands takes true or false, not ${shown(on)}`);
      if (on !== state.talkingHands) change({ talkingHands: on });
    },
    mouth(on) {
      if (typeof on !== "boolean") throw new Error(`incantly: mouth takes true or false, not ${shown(on)}`);
      if (on !== state.mouth) change({ mouth: on });
    },
    mouthStyle(style) {
      if (!(MOUTH_STYLES as readonly unknown[]).includes(style)) throw new Error(`incantly: no mouth style named ${shown(style)}. The styles are ${MOUTH_STYLES.join(", ")}`);
      if (style !== state.mouthStyle) change({ mouthStyle: style });
    },
    routine(routine) {
      if (routine === null) {
        if (state.routine !== null) change({ routine: null });
        return;
      }
      let steps: Routine;
      if (typeof routine === "string") {
        if (!own(ROUTINES, routine)) throw new Error(`incantly: no routine named ${shown(routine)}. The routines are ${Object.keys(ROUTINES).join(", ")}`);
        steps = ROUTINES[routine as RoutineName];
      } else {
        checkRoutine(routine);
        steps = routine.map((s) => ({ dance: s.dance, beats: s.beats }));
      }
      cancelGather();
      change({ routine: steps, dance: null, form: "figure" });
    },
    setBall(look) {
      const next = { ...state.ball, ...look };
      if (!(BALL_SHAPE_NAMES as readonly unknown[]).includes(next.shape)) throw new Error(`incantly: no ball shape named ${shown(next.shape)}. The shapes are ${BALL_SHAPE_NAMES.join(", ")}`);
      if (!(BALL_SURFACE_NAMES as readonly unknown[]).includes(next.surface)) throw new Error(`incantly: no ball surface named ${shown(next.surface)}. The surfaces are ${BALL_SURFACE_NAMES.join(", ")}`);
      if (!(BALL_MOTION_NAMES as readonly unknown[]).includes(next.motion)) throw new Error(`incantly: no ball motion named ${shown(next.motion)}. The motions are ${BALL_MOTION_NAMES.join(", ")}`);
      change({ ball: next });
    },
    handShape(shape) {
      if (!(HAND_SHAPE_NAMES as readonly unknown[]).includes(shape)) throw new Error(`incantly: no hand shape named ${shown(shape)}. The shapes are ${HAND_SHAPE_NAMES.join(", ")}`);
      if (shape !== state.handShape) change({ handShape: shape });
    },
    point(at) {
      // A bad point changes nothing, not even a pose's timer.
      if (at !== null && (!at || !Number.isFinite(at.x) || !Number.isFinite(at.y))) throw new Error("incantly: point() needs { x, y }, each from -1 to 1, or null");
      lowerAt(null, null);
      if (at === null) {
        change({ hands: "away", pointAt: null, handsUntil: null });
        return;
      }
      change({ hands: "point", pointAt: { x: Math.max(-1, Math.min(1, at.x)), y: Math.max(-1, Math.min(1, at.y)) }, handsUntil: null });
    },
    doing(activity) {
      if (!(ACTIVITY_NAMES as readonly unknown[]).includes(activity)) throw new Error(`incantly: no activity named ${shown(activity)}. The activities are ${ACTIVITY_NAMES.join(", ")}`);
      act(activity);
    },
    accent(kind, settings) {
      if (kind !== undefined && !(ACCENT_NAMES as readonly unknown[]).includes(kind)) throw new Error(`incantly: no accent named ${shown(kind)}. The accents are ${ACCENT_NAMES.join(", ")}`);
      const wrong = (problem: string) => new Error(`incantly: in accent(), ${problem}`);
      if (settings !== undefined && (settings === null || typeof settings !== "object" || Array.isArray(settings))) throw wrong("the settings must be an object with any of size, speed, side and lead");
      const given = (settings ?? {}) as Record<string, unknown>;
      for (const part of Object.keys(given)) if (!SETTINGS.includes(part)) throw wrong(`there is no setting named "${part}". The settings are size, speed, side and lead`);
      const { size, speed, side, lead } = given;
      if (size !== undefined && !(typeof size === "number" && Number.isFinite(size) && size >= 0)) throw wrong(`size is ${shown(size)}. It must be a number, 0 or more`);
      if (speed !== undefined && !(typeof speed === "number" && Number.isFinite(speed) && speed > 0)) throw wrong(`speed is ${shown(speed)}. It must be a number above 0`);
      if (side !== undefined && side !== "left" && side !== "right") throw wrong(`side is ${shown(side)}. It must be "left" or "right"`);
      if (lead !== undefined && !(typeof lead === "number" && Number.isFinite(lead) && lead >= 0)) throw wrong(`lead is ${shown(lead)}. It must be a number of seconds, 0 or more`);
      if (state.form !== "figure" || !canAccent(state.activity, kind)) return;
      const ask: AccentAsk = { which: kind ?? "any", options: {} };
      if (size !== undefined) ask.options.size = Math.min(SIZE_MOST, size);
      if (speed !== undefined) ask.options.speed = speed;
      if (side !== undefined) ask.options.side = side === "left" ? -1 : 1;
      if (lead !== undefined) ask.lead = Math.min(LEAD_MOST, lead);
      for (const told of live.asked) told(ask);
    },
    voice(level) {
      if (level !== null && !(typeof level === "number" && Number.isFinite(level))) throw new Error(`incantly: voice() was given ${shown(level)}. It takes a number from 0 to 1, or null`);
      live.voice = level === null ? null : unit(level);
    },
    form(form) {
      cancelGather();
      change({ form });
    },
    character(character) {
      const { head, body } = pairFor(character, state);
      change({ head, body });
    },
    setSpikiness(spikiness) {
      change({ spikiness: unit(spikiness) });
    },
    ballDue: () => gatherDue,
    load(preset) {
      let asked: Loadable;
      if (typeof preset === "string") {
        if (!own(presets, preset)) throw new Error(`incantly: no preset named "${preset}"`);
        asked = presets[preset];
      } else {
        check(preset, "load()");
        asked = preset;
      }
      // A pair that is not allowed throws here, before anything changes.
      const next: Partial<IncantlyState> = pairFor(asked, state);
      if (asked.restingMood !== undefined) next.restingMood = padFor(asked.restingMood);
      if (asked.spikiness !== undefined) next.spikiness = unit(asked.spikiness);
      if (asked.feeling !== undefined) {
        const saved = asked.feeling !== null && typeof asked.feeling === "object" && "until" in asked.feeling ? (asked.feeling.until ?? null) : null;
        const until = asked.hold !== undefined ? Date.now() + asked.hold * 1000 : saved;
        // A saved feeling whose time has passed has returned to the resting mood.
        Object.assign(next, playing(until !== null && until <= Date.now() && asked.hold === undefined ? null : asked.feeling, until));
      }
      if (asked.form !== undefined) {
        // A form given is set as it is, as `form()` sets it, and no ball is booked.
        cancelGather();
        next.form = asked.form;
        if (asked.activity !== undefined) next.activity = asked.activity;
      } else if (asked.activity !== undefined && asked.activity !== state.activity) Object.assign(next, acting(asked.activity));
      // The hands, the ball and the dancing, as saved.
      if (asked.hands !== undefined) next.hands = asked.hands;
      if (asked.pointAt !== undefined) next.pointAt = asked.pointAt === null ? null : { x: Math.max(-1, Math.min(1, asked.pointAt.x)), y: Math.max(-1, Math.min(1, asked.pointAt.y)) };
      // Loading the hands takes them over: an old pose's timer stops, and a saved one still to run starts again.
      if (asked.hands !== undefined || asked.pointAt !== undefined || asked.handsUntil !== undefined) {
        const until = typeof asked.handsUntil === "number" && asked.handsUntil > Date.now() && (next.pointAt !== undefined ? next.pointAt : state.pointAt) === null ? asked.handsUntil : null;
        next.handsUntil = until;
        lowerAt(until, next.hands ?? state.hands);
      }
      if (asked.handShape !== undefined) next.handShape = asked.handShape;
      if (asked.ball !== undefined) {
        // Only the parts given; one left undefined keeps its value.
        const given = Object.fromEntries(Object.entries(asked.ball).filter(([, v]) => v !== undefined));
        next.ball = { ...state.ball, ...given };
      }
      if (asked.talkingHands !== undefined) next.talkingHands = asked.talkingHands;
      if (asked.mouth !== undefined) next.mouth = asked.mouth;
      if (asked.mouthStyle !== undefined) next.mouthStyle = asked.mouthStyle;
      if (asked.dance !== undefined) next.dance = asked.dance;
      if (asked.routine !== undefined) next.routine = asked.routine === null ? null : asked.routine.map((s) => ({ dance: s.dance, beats: s.beats }));
      // A dance and a routine are not both played. A routine given wins; a dance given alone ends the routine playing now.
      if (next.routine) next.dance = null;
      else if (asked.dance && asked.routine === undefined) next.routine = null;
      // Dancing needs the figure, so a ball booked for working is called off, as dance() and routine() do.
      if (asked.dance || asked.routine) cancelGather();
      // A ball booked in a saved store: booked again for the same time, or left unbooked when it was null.
      if (asked.ballDue !== undefined) {
        cancelGather();
        const working = (next.activity ?? state.activity) === "working";
        const figure = (next.form ?? state.form) === "figure";
        if (balls && typeof asked.ballDue === "number" && working && figure) bookGather(asked.ballDue);
      }
      change(next);
    },
    setColours(colours) {
      const nextFeelings = feelingsWith(colours);
      made.colours = colours;
      made.feelings = nextFeelings;
      made.coloursVersion += 1;
    },
  };
  MADE.set(incantly, made);
  return incantly;
}
