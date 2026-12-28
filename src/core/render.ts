// The render loop: reads a incantly's state every frame, eases the figure and its
// feeling towards it, lays the accents and the voice on top, and draws one
// frame with the shader. No React.
import { accentBlink, accentFeel, accentLayers, accentPause, accentSway, accentTurn, accented, accenting, askAccent, calmAccents, dueAccents, newAccents, newLayers, pickAccent, restAccents, voiceNow, voicing, type AccentAsk, type Waiting } from "./accents.ts";
import { ACTIVITY_VALUES, isTalking, layered } from "./activities.ts";
import { BALL, BODY_PATCHES, BODY_SWAY, CHIN_DRAWN, DEFAULTS, DRIFT, FUR_HEIGHT, GAZE_REACH, HEAD_REACH, LEAN_ZOOM, MORPH_TIME, PACE, PALING_FULL, PATCH_BODY, POP, POP_FULL, POP_REACH, SPROUTS_FULL, type Params } from "./data.ts";
import { EASED, FEELINGS, FEELING_NAMES, copyFeeling, drifting, easeNumbers, feelEased, settleFeeling, settleNumbers, type Feeling } from "./feelings.ts";
import { drawnFlow, drawnFront, flowing, rippleOn, waveShape, type Flowed } from "./follow-through.ts";
import { faceFrame } from "./framing.ts";
import { createProgram, getSharedRenderer, type Program, type SharedRenderer } from "./gl.ts";
import { melting, newMelt } from "./melt.ts";
import { feelingAt, feelingsFor } from "./pad.ts";
import { labStamp } from "./lab.ts";
import { feelingsWith } from "./colours.ts";
import { mouthGoal } from "./mouth.ts";
import { danceAt, routineAt, type DanceName, type Routine } from "./dances.ts";
import { BALL_BOUNDS, BALL_DEFAULT, BALL_MOTIONS, BALL_SHAPES, BALL_SURFACES, CHARGE_TIME } from "./balls.ts";
import { HAND_REACH, HAND_SHAPES, POSES, capHeight, easeHand, talkingHands, moving as handMoving, numbersOf, type HandMotion, type HandNumbers, type HandPose, type Pose } from "./hands.ts";
import { LOOKS, type LookName } from "./shader/looks/index.ts";

/** A colour as three numbers 0 to 1, or null when it is not a six-digit hex colour. */
function hexRgb(hex: string | undefined): [number, number, number] | null {
  const m = hex ? /^#?([0-9a-f]{6})$/i.exec(hex.trim()) : null;
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
import { HEAD_LIFT, eyeRoom, figureFor, mixFigures, tableFor, type Figure } from "./parts/figure.ts";
import { HEADS, SAMPLES } from "./parts/heads.ts";
import { blinkNow, blinking, newBlinker, newMind, seenFrom, think, towards, unitPx } from "./attention.ts";
import { PATCH_COUNT, RAMP_STOPS } from "./shader/colour-glsl.ts";
import { BLOBS, newSprouts, sprouting, sproutsOut } from "./sprouts.ts";
import { madeOf, type IncantlyState } from "./state.ts";
import { CAT } from "./temperaments.ts";
import type { Pad, Size, Vec } from "./types.ts";

export type MountOptions = {
  /** A fixed turn (−1 to 1, positive right and up) or a ref to an element to look at. Overrides the pointer. */
  target?: Vec | { readonly current: Element | null } | null;
  /** Show the full bust by default, or frame the face alone for a small avatar. */
  framing?: "bust" | "face";
  /** Draws each state arrived and unmoving: no blink, no following, no easing. For reduced motion and for pictures. */
  still?: boolean;
  /** Settings of the look, over the defaults. */
  params?: Partial<Params>;
  /** An art style to draw the figure in. Left out or "none" is Incantly's own. */
  look?: LookName;
  /** How much of the art style shows, 0 to 1. Default 1. */
  lookAmount?: number;
  /** The art style's own size (pixels, dots, lines) times this. Default 1. */
  lookSize?: number;
  /** Colours for the art style's ink and paper, as hex strings. Left out, the style picks its own. */
  lookInk?: string;
  lookPaper?: string;
};

export type Mounted = {
  /** Replaces the options. */
  update: (options: MountOptions) => void;
  /** Stops drawing and lets go of the pointer. */
  destroy: () => void;
};

const samePoint = (a: Pad, b: Pad) => a.pleasure === b.pleasure && a.arousal === b.arousal && a.dominance === b.dominance;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Read both boxes in the same viewport. CSS transforms, scrolling and remounts can move either one.
function elementTarget(element: Element | null, canvas: HTMLCanvasElement, size: Size, lift: number) {
  if (!element?.isConnected || element.checkVisibility?.({ checkVisibilityCSS: true, checkOpacity: true }) === false) return null;
  const box = element.getBoundingClientRect();
  const view = canvas.getBoundingClientRect();
  if (!box.width || !box.height || !view.width || !view.height) return null;
  return towards({
    x: (box.left + box.width / 2 - view.left) * size.width / view.width,
    y: (box.top + box.height / 2 - view.top) * size.height / view.height,
  }, size, lift);
}

// Lower the spring destinations. A new feeling then starts at the amplitude on screen.
function motionAt(wanted: Feeling, settleAt?: number | null) {
  if (settleAt == null) return wanted;
  const elapsed = Date.now() - settleAt;
  if (elapsed <= 0) return wanted;
  const amount = 1 - 0.92 * smooth(clamp01(elapsed / 2000));
  return { ...wanted, bounce: wanted.bounce * amount, tremble: wanted.tremble * amount, dart: wanted.dart * amount };
}

/**
 * Draws a incantly on a canvas until `destroy` is called. `incantly` is anything with
 * a readable `state`. Throws when WebGL is missing or the shader fails.
 */
export function mount(canvas: HTMLCanvasElement, incantly: { readonly state: IncantlyState }, options: MountOptions = {}): Mounted {
  const canShare = typeof document !== "undefined" && typeof document.createElement === "function";
  const ctx = canShare ? canvas.getContext("2d") : null;
  let directGl: WebGLRenderingContext | null = null;
  let directProgram: Program | null = null;
  if (ctx) {
    // Ensure WebGL is available upfront (shares one offscreen context across all mascots on the page).
    getSharedRenderer();
  } else {
    directGl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: true });
    if (!directGl) throw new Error("incantly: WebGL is not available");
    directProgram = createProgram(directGl);
    directGl.clearColor(0, 0, 0, 0);
  }
  const made = madeOf(incantly);
  const follows = made?.followPointer ?? true;
  // The feelings this incantly shows: the designed ones, or those with its colours option applied.
  // Made again here, so a feeling defined after the store was made is in it before the first frame.
  let shown = made ? feelingsWith(made.colours) : FEELINGS;
  let seenColours = made?.coloursVersion ?? 0;
  if (shown.calm.ramp.length !== RAMP_STOPS * 3 || shown.calm.body.length !== PATCH_COUNT * 3) throw new Error("incantly: a feeling's colours do not match the shader");

  let live = options;

  let pointer: Vec | null = null;
  const onMove = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const onLeave = () => {
    pointer = null;
  };
  // A lifted finger leaves no pointer behind.
  const onUp = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") pointer = null;
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerdown", onMove);
  window.addEventListener("pointerup", onUp);
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("blur", onLeave);

  // The store tells every canvas about a gesture. Each canvas has its own clock.
  const accents = newAccents();
  const asked: AccentAsk[] = [];
  const waiting: Waiting = [];
  let lastTurn = made?.live.turn;
  // A new gesture can arrive before the first frame after an interruption.
  const syncAccents = () => {
    if (lastTurn === made?.live.turn) return;
    lastTurn = made?.live.turn;
    asked.length = 0;
    waiting.length = 0;
    calmAccents(accents);
  };
  const onAsked = (ask: AccentAsk) => {
    syncAccents();
    asked.push(ask);
  };
  made?.live.asked.add(onAsked);

  // The figure. A change of head or body eases from the figure as drawn to the new one.
  let pair = { head: incantly.state.head, body: incantly.state.body };
  let feelings = feelingsFor(shown, HEADS[pair.head].feelings);
  let figure: Figure = figureFor(pair);
  let from = figure;
  let to = figure;
  let morph = 1;
  let seenLab = labStamp();
  // Seconds the ball has been out, for its motion, and how far a charge has filled.
  let ballTime = 0;
  // How far into a dance the figure is, 0 to 1, and the last dance, so it can fade out.
  let danceWeight = 0;
  let talkWeight = 0;
  // The mouth as drawn, easing to what the feeling and the voice ask for.
  const mouthNow = mouthGoal(incantly.state.feeling ?? incantly.state.restingMood, 0, incantly.state.mouthStyle);
  let mouthShow = incantly.state.mouth ? 1 : 0;
  let lastDance: DanceName | null = null;
  let lastRoutine: Routine | null = null;
  let routineFrom = 0;
  let ballCharge = 0;
  // The hands as drawn: where each is on the screen in units, its turn in radians and size, and its fingers. They ease to each pose.
  const handsNow = { right: numbersOf(POSES.away.right), left: numbersOf(POSES.away.left), started: false };
  const bytes = new Uint8Array(SAMPLES * 3 * 4);
  let ranges = tableFor(figure, bytes);
  const outlineOwner = {};
  let outlineVersion = 1;
  if (directProgram) {
    directProgram.table("uOutline", 0, ranges.width, ranges.height, ranges.bytes);
  }

  // What it feels just now, part of the way between feelings while it changes.
  let point: Pad = incantly.state.feeling ?? incantly.state.restingMood;
  const wanted = feelingAt(point, copyFeeling(FEELINGS.calm), feelings);
  const base = copyFeeling(motionAt(wanted, made?.live.settleAt));
  const activity = { ...ACTIVITY_VALUES[incantly.state.activity] };
  const feel = copyFeeling(wanted);
  // The eased feeling with the accent offsets on top.
  const drawn = copyFeeling(feel);
  // The squash and stretch it gets on arriving at a feeling.
  let pop = 0;
  let popSpeed = 0;
  const ramp: number[] = [];
  const body: number[] = [];
  const patches: number[] = new Array(PATCH_COUNT * 4).fill(0);
  // How far the colours have travelled, counted up frame by frame so a new feeling changes their speed and never jumps them.
  const flowed: Flowed = { x: 0, y: 0, swirl: 0 };
  // The follow-through an accent leaves on the loose parts, and the colours' travel with it on top.
  const layers = newLayers();
  const flowDrawn: Flowed = { x: 0, y: 0, swirl: 0 };
  // What grows out of the head, and where each stroke of it is on screen.
  const sprouts = newSprouts();
  const blobEnds: number[] = new Array(BLOBS * 4).fill(0);
  const blobFat: number[] = new Array(BLOBS * 2).fill(0);
  let mind = newMind();
  const melt = newMelt();
  const blinker = newBlinker(0, CAT.blinkGap);

  let raf = 0;
  let last = 0;
  let clock = 0;

  /** Moves the figure on by `dt` seconds, sets everything the shader reads and draws the frame. */
  const step = (dt: number) => {
    const state = incantly.state;
    const still = live.still ?? false;
    const target = live.target;
    const face = live.framing === "face";
    const p = { ...DEFAULTS, ...live.params };

    syncAccents();
    const speaking = isTalking(state.activity);
    const whole = state.form === "figure" && melt.amount < 0.02;
    if (still) {
      restAccents(accents);
      waiting.length = 0;
    } else {
      if (!whole) {
        calmAccents(accents);
        waiting.length = 0;
      } else if (speaking || state.activity === "listening") {
        dueAccents(accents, waiting, point, dt);
        for (const call of asked) {
          const kind = call.which === "any" ? pickAccent(accents) : call.which;
          // With no lead its preparation is left out and the head's stroke starts as the call is made. With a lead the stroke starts that many seconds on.
          askAccent(accents, waiting, kind, point, call.lead, call.options);
        }
      }
      // The voice moves the figure on every word, while it is speaking and whole. With no loudness passed in the figure makes its own.
      const talking = speaking && whole;
      voicing(accents, talking ? (made ? made.live.voice : null) : 0, accentFeel(point).size);
      accenting(accents, dt);
    }
    asked.length = 0;
    // A gap or a hold stops a share of the figure's own motion: its clock, its waves and its colours. The look at the pointer and the feeling's springs keep real time.
    const paused = accentPause(accents);
    const moving = dt * (1 - paused);
    if (!still) clock += moving;

    const size = { width: canvas.clientWidth, height: canvas.clientHeight };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(size.width * dpr);
    const height = Math.round(size.height * dpr);
    if (width <= 0 || height <= 0) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      directGl?.viewport(0, 0, width, height);
    }

    // Something made in the lab changed: its head is redrawn and its feelings are read again.
    if (labStamp() !== seenLab) {
      seenLab = labStamp();
      // Made again from the current definitions, with this store's colours, so an edited feeling shows as edited.
      shown = made ? feelingsWith(made.colours) : FEELINGS;
      seenColours = made?.coloursVersion ?? 0;
      from = figure;
      to = figureFor(pair);
      morph = 0;
      feelings = feelingsFor(shown, HEADS[pair.head].feelings);
      feelingAt(point, wanted, feelings);
    }
    // Live colour update via `setColours` — updates shader palette in place without recreating WebGL.
    if (made && made.coloursVersion !== seenColours) {
      seenColours = made.coloursVersion;
      shown = made.feelings;
      feelings = feelingsFor(shown, HEADS[pair.head].feelings);
      feelingAt(point, wanted, feelings);
      for (let i = 0; i < wanted.ramp.length; i++) base.ramp[i] = wanted.ramp[i];
      for (let i = 0; i < wanted.body.length; i++) base.body[i] = wanted.body[i];
    }
    // The head and body. A new pair starts from whatever is drawn at this moment.
    if (state.head !== pair.head || state.body !== pair.body) {
      pair = { head: state.head, body: state.body };
      from = figure;
      to = figureFor(pair);
      morph = 0;
      feelings = feelingsFor(shown, HEADS[pair.head].feelings);
      feelingAt(point, wanted, feelings);
    }
    if (morph < 1) {
      morph = still ? 1 : Math.min(1, morph + dt / MORPH_TIME);
      figure = morph >= 1 ? to : mixFigures(from, to, smooth(morph));
      ranges = tableFor(figure, bytes);
      outlineVersion++;
      directProgram?.table("uOutline", 0, ranges.width, ranges.height, ranges.bytes);
    }

    const temperament = CAT;
    const ref = target && "current" in target;
    const lift = face ? 0 : HEAD_LIFT;
    const look = ref ? elementTarget(target.current, canvas, size, lift) : target;
    if (still || (look && !ref)) {
      mind = newMind();
      if (look && Number.isFinite(look.x) && Number.isFinite(look.y)) {
        const x = Math.min(1, Math.max(-1, look.x));
        const y = Math.min(1, Math.max(-1, look.y));
        mind.focus = { x, y };
        mind.head = { x, y };
        mind.body = { x: x * temperament.body.gain, y: y * temperament.body.gain };
      }
    } else {
      // A blink follows the settle of a larger accent some of the time.
      if (accentBlink(accents)) blinkNow(blinker, clock, temperament.blinkGap);
      const shut = blinking(blinker, clock, temperament.blinkGap);
      const lids = shut ? ([0, 0] as const) : ([1, 1] as const);
      // With following off it sees no pointer.
      think(mind, follows ? seenFrom(pointer, size, lift) : null, temperament, lids, PACE, dt, look);
    }
    const range = (figure.turn * Math.PI) / 180;
    // An accent's turn is added to the look at the pointer. The two together stay under the furthest the head turns.
    const headX = accentTurn(accents, mind.head.x);
    const yaw = headX * range;

    // The feeling. Every number eases to the wanted one's with the activity's layer on top, and arriving at a feeling gives it a push that rings down.
    const over = made?.live.over ?? EASED.over;
    const next: Pad = state.feeling ?? state.restingMood;
    const moved = !samePoint(next, point);
    if (moved) {
      const far = Math.hypot(next.pleasure - point.pleasure, next.arousal - point.arousal, next.dominance - point.dominance);
      point = next;
      feelingAt(point, wanted, feelings);
      // A short move in the space gets a share of the push, and a slower change a smaller one.
      if (!still) popSpeed += POP.kick * wanted.pop * Math.min(1, far / POP_REACH) * Math.min(1, POP_FULL / over);
    }
    // A new activity can start while the feeling is still changing.
    const layer = ACTIVITY_VALUES[state.activity];
    const goal = motionAt(wanted, made?.live.settleAt);
    if (still) {
      settleFeeling(base, goal);
      settleNumbers(activity, layer);
      pop = 0;
      popSpeed = 0;
    } else {
      // Every number eases in and out, the eyes first and the colours last.
      feelEased(base, goal, dt, over);
      easeNumbers(activity, layer, dt, EASED.over);
      // In small equal steps, so a slow frame cannot throw the spring.
      const w = 2 * Math.PI * POP.hz;
      const steps = Math.max(1, Math.ceil(dt * 120));
      for (let i = 0; i < steps; i++) {
        popSpeed += (-w * w * pop - 2 * POP.damping * w * popSpeed) * (dt / steps);
        pop += popSpeed * (dt / steps);
      }
    }
    layered(base, activity, feel);
    // An activity sets the colours' pace and an accent gives it a short push. Both are counted into the distance travelled.
    if (!still) flowing(flowed, feel, p.flow, accents, moving);
    // An accent is added to the eased feeling and never changes it.
    accented(feel, accents, drawn);
    // The loose parts trail the accent. The colour field slides late with the head and comes back.
    accentLayers(accents, layers);
    drawnFlow(flowed, layers, flowDrawn);
    // Movement that keeps going while the feeling lasts.
    const bounce = feel.bounce * Math.abs(Math.sin(clock * 5.2));
    const tremble = feel.tremble * Math.sin(clock * 41) * (0.6 + 0.4 * Math.sin(clock * 7.3));
    // The eyes hold one place, then dart to another.
    const dart = feel.dart * Math.tanh(5 * Math.sin(clock * 2.3)) * (0.75 + 0.25 * Math.sin(clock * 0.9));
    const stretch = Math.exp(0.16 * pop + 0.05 * bounce);

    const lookId = LOOKS[live.look ?? "none"] ?? 0;
    const lookAmount = live.lookAmount ?? 1;
    const styled = lookId >= 0.5 && lookAmount > 0;
    let renderer: SharedRenderer | null = null;
    let program: Program;
    if (ctx) {
      renderer = getSharedRenderer();
      program = renderer.begin(width, height, styled);
      renderer.syncOutline(outlineOwner, outlineVersion, ranges.width, ranges.height, ranges.bytes);
    } else {
      program = directProgram!;
    }

    program.set("uRes", width, height);
    program.set("uRange", ranges.headRange, ranges.bodyRange);
    program.set("uHead", figure.wide, figure.half, figure.pivot, figure.depth);
    program.set("uDrift", figure.drift * figure.wide);
    program.set("uBody", figure.top, figure.base, figure.neck, figure.widest);
    // The head tips sideways when curious. A turn alone does not lean it: the
    // chin swings towards the look and the skull stays over the neck.
    // A dance moves the whole figure to its beat; it fades in and out over half a second.
    // A routine plays its dances one after another from the moment it starts.
    const playing = state.dance !== null || state.routine !== null;
    danceWeight = still ? (playing ? 1 : 0) : Math.min(1, Math.max(0, danceWeight + (playing ? dt : -dt) * 2));
    if (state.dance) {
      lastDance = state.dance;
      lastRoutine = null;
    }
    // Once a stopped routine has faded out, starting it again starts it from the top.
    if (!playing && danceWeight <= 0) lastRoutine = null;
    if (state.routine && state.routine !== lastRoutine) {
      lastRoutine = state.routine;
      routineFrom = clock;
    }
    const dancing = danceWeight <= 0 ? null : lastRoutine ? routineAt(lastRoutine, still ? 0 : clock - routineFrom) : lastDance ? danceAt(lastDance, still ? 0 : clock) : null;
    const dw = dancing ? danceWeight : 0;
    const turn = [yaw, mind.head.y * range * 0.6 - drawn.nod - dw * (dancing?.nod ?? 0), mind.tilt + drawn.roll + dw * (dancing?.roll ?? 0)] as const;
    program.set("uTurn", ...turn);
    program.set("uOpen", mind.openLeft, mind.openRight);
    const gazeX = (mind.gaze.x + drawn.gazeX + dart) * GAZE_REACH.x * figure.wide;
    const gazeY = (mind.gaze.y + drawn.gazeY + 0.3 * dart) * GAZE_REACH.y * figure.half;
    program.set("uGaze", gazeX, gazeY);
    program.set("uSway", mind.body.x * BODY_SWAY + accentSway(accents) + dw * (dancing?.sway ?? 0));
    program.set("uReach", headX * HEAD_REACH.x + 0.0035 * tremble + dw * (dancing?.reachX ?? 0), mind.head.y * HEAD_REACH.y + drawn.lift + 0.016 * bounce + 0.02 * pop + dw * (dancing?.reachY ?? 0));
    program.set("uZoom", 1 + LEAN_ZOOM * temperament.leanIn * mind.interest + drawn.lean);
    // The eyes. A feeling can only grow them as far as the face has room.
    const eyes = figure.eyes;
    const widest = drawn.eyeSize * drawn.eyeWide * (1 + Math.max(drawn.uneven, 0));
    program.set("uEye", eyes.x, eyes.y, eyes.halfWide, eyes.halfTall);
    program.set("uPill", eyes.pill);
    program.set("uEyeSize", drawn.eyeSize * Math.min(1, eyeRoom(figure, Math.abs(gazeX)) / Math.max(widest, 1e-3)));
    // A head says how far its eyes' outer corners are lowered. A feeling says how far it raises them, and the shader takes the angle raised.
    program.set("uEyeForm", drawn.eyeWide, drawn.eyeTall, ((eyes.swing * drawn.eyeTilt - eyes.tilt) * Math.PI) / 180, drawn.uneven);
    program.set("uLids", drawn.lidTop, drawn.lidTopLean, drawn.lidBottom, drawn.lidBottomLean);
    // The spikes. One setting scales how tall everything spike-like stands on the figure and on the ball.
    // They stand a little taller while an accent has the head away from rest, and on each syllable of the voice.
    const spikiness = clamp01(state.spikiness);
    const paling = Math.min(1, spikiness / PALING_FULL);
    program.set("uFur", FUR_HEIGHT * p.fur * feel.fur * spikiness * layers.fur);
    program.set("uShow", paling, paling);
    program.set("uRag", feel.furRag);
    const headWide = feel.headWide / Math.sqrt(stretch);
    const headTall = feel.headTall * stretch;
    program.set("uWide", headWide, feel.shoulders);
    // The mouth. The feeling gives its shape, the voice opens it on each word, and every part eases so it moves smoothly.
    {
      const talkingNow = speaking && whole;
      const v = voiceNow(accents);
      // The sound just now, with its quiet floor taken off, so the mouth shuts between syllables and opens on each one.
      const sound = Math.min(1, Math.max(0, (v.level - 0.14) / 0.7));
      const goal = mouthGoal(point, talkingNow ? (still ? 0.5 : state.mouthStyle === "open" ? sound : v.beat) : 0, state.mouthStyle);
      if (still) Object.assign(mouthNow, goal);
      else {
        // It opens and shuts quickly with the words; its shape changes more slowly with the feeling.
        const quick = 1 - Math.exp(-30 * dt);
        const slow = 1 - Math.exp(-6 * dt);
        mouthNow.open += (goal.open - mouthNow.open) * quick;
        mouthNow.stretch += (goal.stretch - mouthNow.stretch) * quick;
        // A line's bend follows the words too, so it smiles on each one.
        mouthNow.curve += (goal.curve - mouthNow.curve) * (state.mouthStyle === "line" && talkingNow ? 1 - Math.exp(-12 * dt) : slow);
        for (const key of ["round", "lines", "press"] as const) mouthNow[key] += (goal[key] - mouthNow[key]) * slow;
      }
      mouthShow += ((state.mouth ? 1 : 0) - mouthShow) * (still ? 1 : 1 - Math.exp(-8 * dt));
      const eyes = figure.eyes;
      // Under the eyes by a little more than an eye's half height, and about as wide as the eyes are apart.
      const drop = (eyes.halfTall * 1.15 + 0.17 * figure.half) * headTall;
      program.set("uMouth", mouthNow.open, mouthNow.curve, eyes.x * headWide * 0.62 * (1 + 0.14 * mouthNow.stretch), mouthShow);
      program.set("uMouthForm", mouthNow.round, mouthNow.lines, drop, mouthNow.press);
    }
    // The jaw is the head's own at CHIN_DRAWN and fills out from there.
    program.set("uChin", clamp01((p.chin + feel.chin - CHIN_DRAWN) / (1 - CHIN_DRAWN)));
    program.set("uTall", headTall);
    program.set("uSag", drawn.sag - 0.012 * bounce + dw * (dancing?.sag ?? 0));

    // The hands. Each pose says where a hand goes on the body or the head; that becomes a place on the screen here,
    // so the hands keep their place as the character, the feeling and the head's lean change.
    {
      const pose: Pose = (POSES as Record<string, Pose>)[state.hands] ?? POSES.away;
      const headAtX = mind.body.x * BODY_SWAY + accentSway(accents) + headX * HEAD_REACH.x;
      const headAtY = mind.head.y * HEAD_REACH.y + drawn.lift + 0.016 * bounce + 0.02 * pop;
      const scale = 1.35 * Math.min(1.3, Math.max(0.75, Math.sqrt(figure.wide * figure.half) / 0.14));
      const shoulders = Math.max(0.16, figure.widest * feel.shoulders);
      const place = (h: HandPose, side: 1 | -1): HandNumbers => {
        const n = numbersOf(h);
        // Hands held by the body go with it as it sways in a dance.
        const body = { x: side * h.x * shoulders + dw * (dancing?.sway ?? 0), y: figure.top + h.y - drawn.sag - dw * (dancing?.sag ?? 0) };
        const head = { x: side * h.x * figure.wide * headWide + headAtX, y: h.y * figure.half * headTall + headAtY };
        const at = h.on === "head" ? head : body;
        n.x = at.x;
        n.y = at.y;
        // A positive turn sends the fingers towards the figure's middle.
        n.turn = (-h.turn * Math.PI) / 180;
        n.size = h.size * scale;
        n.thumbAngle = (h.thumbAngle * Math.PI) / 180;
        return n;
      };
      const goalR = place(pose.right, -1);
      const goalL = place(pose.left, 1);
      // Pointing: the hand on the target's side reaches out towards it, its first finger along the line.
      if (state.hands === "point" && state.pointAt) {
        const target = { x: state.pointAt.x * 0.6, y: headAtY + state.pointAt.y * 0.5 };
        const side: 1 | -1 = target.x >= 0 ? 1 : -1;
        const goal = side === 1 ? goalL : goalR;
        const from = { x: side * shoulders * 1.05, y: figure.top - 0.02 };
        // The hand stays near the shoulder and the finger does the reaching.
        const reach = 0.25;
        goal.x = from.x + (target.x - from.x) * reach;
        goal.y = from.y + (target.y - from.y) * reach;
        const dx = (target.x - goal.x) * side;
        const dy = target.y - goal.y;
        // The shader stands a finger along (side * sin(turn), cos(turn)), so this lays it along the line to the target.
        goal.turn = Math.PI / 2 - Math.atan2(dy, dx);
        const other = place(POSES.away.left, side === 1 ? -1 : 1);
        const open = numbersOf(POSES.point.right);
        Object.assign(goal, { c0: open.c0, c1: open.c1, c2: open.c2, c3: open.c3, thumb: open.thumb, spread: open.spread, show: 1 });
        Object.assign(side === 1 ? goalR : goalL, other);
      }
      // While it speaks, whole, with its hands free, they come up and move with the voice: a gesture a phrase, a beat a word.
      const free = state.talkingHands && speaking && whole && state.hands === "away";
      talkWeight = still ? (free ? 1 : 0) : Math.min(1, Math.max(0, talkWeight + (free ? dt * 3 : -dt * 2)));
      if (talkWeight > 0) {
        const v = voiceNow(accents);
        const talk = talkingHands(v.phrases, still ? 0 : v.beat, still ? 1 : v.phrase, point, still ? 0 : v.emphasis);
        const tr = place(talk.right, -1);
        const tl = place(talk.left, 1);
        for (const key of Object.keys(goalR) as (keyof HandNumbers)[]) {
          goalR[key] += (tr[key] - goalR[key]) * talkWeight;
          goalL[key] += (tl[key] - goalL[key]) * talkWeight;
        }
      }
      // While it dances, the dance holds the hands, blended in as the dance fades in.
      if (dancing && dw > 0) {
        const dr = place(dancing.right, -1);
        const dl = place(dancing.left, 1);
        for (const key of Object.keys(goalR) as (keyof HandNumbers)[]) {
          goalR[key] += (dr[key] - goalR[key]) * dw;
          goalL[key] += (dl[key] - goalL[key]) * dw;
        }
      }
      if (!handsNow.started || still) {
        Object.assign(handsNow.right, goalR);
        Object.assign(handsNow.left, goalL);
        handsNow.started = true;
      } else {
        // A dance's hands follow the beat closely, talking hands follow the words, and a pose eases in more slowly.
        const rate = dw > 0.5 ? 28 : talkWeight > 0.5 ? 16 : 9;
        easeHand(handsNow.right, goalR, dt, rate);
        easeHand(handsNow.left, goalL, dt, rate);
      }
      const drawR = { ...handsNow.right };
      const drawL = { ...handsNow.left };
      // The highest a hand goes, for every pose, dance and talking hand alike: its middle stops softly at HAND_REACH
      // above the top of the head, so a raised hand or a dance never flies off over it.
      const ceiling = headAtY + figure.half * headTall + HAND_REACH.above;
      const cap = (d: HandNumbers) => (d.y = capHeight(d.y, ceiling));
      if (!still && dw <= 0.5) {
        // A pose's own movement (a dance brings its own), in the hand's own share of the shoulders, then back to units.
        const motion: HandMotion = state.hands === "point" && state.pointAt ? "tap" : pose.motion;
        for (const [d, side] of [[drawR, -1], [drawL, 1]] as const) {
          const base = { ...d };
          const shares = { ...d, x: Math.abs(d.x) / shoulders, y: 0, turn: 0 };
          handMoving(motion, clock, side === -1 ? 1 : -1, shares);
          d.x = base.x + side * (shares.x - Math.abs(base.x) / shoulders) * shoulders;
          d.y = base.y + shares.y;
          d.turn = base.turn - (shares.turn * Math.PI) / 180;
          d.c0 = shares.c0;
          d.c1 = shares.c1;
          d.c2 = shares.c2;
          d.c3 = shares.c3;
          d.thumb = shares.thumb;
          d.width = shares.width;
        }
      }
      // A clap meets in the middle whatever the shoulders' width: the palms' inner edges just touch.
      if (!still && dw <= 0.5 && pose.motion === "clap" && state.hands === "clap") {
        for (const [d, side] of [[drawR, -1], [drawL, 1]] as const) {
          const share = Math.abs(d.x) / shoulders;
          const open = Math.min(1, Math.max(0, (share - 0.11) / 0.42));
          const touch = 0.027 * d.size * d.width;
          d.x = side * (touch + (0.5 * shoulders - touch) * open);
        }
      }
      cap(drawR);
      cap(drawL);
      program.set("uHandShape", HAND_SHAPES[state.handShape] ?? 0);
      program.set("uHandWidth", drawR.width, drawL.width);
      program.set("uHandBack", drawR.back, drawL.back);
      for (const [name, d] of [["R", drawR], ["L", drawL]] as const) {
        program.set(`uHand${name}`, d.x, d.y, d.turn, d.size);
        program.set(`uFinger${name}`, d.c0, d.c1, d.c2, d.c3);
        program.set(`uThumb${name}`, d.thumb, d.thumbAngle, d.spread, clamp01(d.show));
      }
    }
    program.set("uFlowed", flowDrawn.x, flowDrawn.y, flowDrawn.swirl);
    const flowSize = Math.hypot(feel.flowX, feel.flowY) || 1;
    program.set("uFlow", feel.flowX / flowSize, feel.flowY / flowSize, feel.swirl);
    // The colours never sit still, whether or not the feeling is changing. An activity turns them all round the wheel.
    program.setList("uRamp", 3, drifting(feel.ramp, clock, DRIFT.swing, ramp, feel.hue));
    program.setList("uPatchColor", 3, drifting(feel.body, clock + 40, DRIFT.swing, body, feel.hue));
    // The body's patches sit on this body, and travel the way the colours flow, each round its own place.
    const patchSize = Math.sqrt(Math.min(1.2, figure.widest / PATCH_BODY));
    for (let i = 0; i < BODY_PATCHES.length; i++) {
      const patch = BODY_PATCHES[i];
      patches[i * 4] = patch.x * figure.widest + DRIFT.wander * Math.sin(flowDrawn.x * 1.3 + flowDrawn.swirl * 0.8 + i * 2.1);
      patches[i * 4 + 1] = figure.top - patch.depth + DRIFT.wander * Math.sin(flowDrawn.y * 1.3 + flowDrawn.swirl * 0.8 + i * 1.7 + 1.57);
      patches[i * 4 + 2] = patch.radius * patchSize;
    }
    program.setList("uPatch", 4, patches);
    program.set("uSlide", DRIFT.slide);
    program.set("uGlow", p.glow * feel.glow);
    program.set("uSoft", p.soft);
    program.set("uBreath", Math.sin(clock * 1.3));
    // The ball keeps the figure's feelings: more interest sends waves across it faster and stands its spikes taller.
    const stir = Math.hypot(mind.headSpeed.x, mind.headSpeed.y);
    // The waves have the feeling's own manner, on the figure and on the ball alike.
    const shape = waveShape(feel, p.waveLength, p.spikeSize);
    const waveLength = shape.length;
    // A settled ball turns back through one turn as it opens.
    melting(melt, state.form === "ball", null, still, mind.interest, stir, feel.furPace * (1 - paused), waveLength, feel.furUp, feel.furOften, dt, p.spins > 0 ? 1 / p.spins : 0, shape.rag, shape.gap);
    // On an accent's beat a wave of its own sets off from the side the head moved from.
    if (!still) rippleOn(accents, melt, feel, shape, dt);
    const radius = BALL.radius * p.ballSize;
    const [wave, leaving] = melt.waves;
    program.set("uBall", melt.amount);
    // What grows out of the head runs to the wanted feeling's shapes, and draws back in before the head gathers into the ball.
    sprouting(sprouts, wanted, clock, figure, headWide, headTall, Math.min(1, spikiness / SPROUTS_FULL), still, dt);
    const drawnIn = Math.min(1, Math.max(0, melt.amount / 0.3));
    const running = sproutsOut(sprouts, figure, turn, headWide, headTall, 1 - drawnIn * drawnIn * (3 - 2 * drawnIn), blobEnds, blobFat);
    const framing = face ? faceFrame(size, figure, { amount: melt.amount, radius, feel, spikiness }) : null;
    program.set("uFace", face ? 1 : 0);
    program.set("uUnit", (framing?.unit ?? unitPx(size)) * dpr);
    program.set("uLift", framing?.lift ?? HEAD_LIFT);
    program.setList("uBlob", 4, blobEnds);
    program.setList("uBlobFat", 2, blobFat);
    // Strokes that are running go soft and run together.
    program.set("uBlobs", running < 0 ? 0 : 1, 0.003 + 0.02 * Math.max(running, 0));
    program.set("uSpin", melt.turned * p.spins * 2 * Math.PI);
    // The ball's look: its shape, surface and motion. A charge fills while the ball is out, and empties when it goes.
    const ballLook = state.ball ?? BALL_DEFAULT;
    const motion = BALL_MOTIONS[ballLook.motion] ?? 0;
    const formed = melt.amount > 0.9;
    ballTime += formed ? dt : 0;
    // Held still, a formed ball shows its charge full and nothing fills over time.
    if (still) ballCharge = formed ? 1 : 0;
    else ballCharge = formed ? Math.min(1, ballCharge + dt / CHARGE_TIME) : Math.max(0, ballCharge - dt * 2);
    const pulse = motion === 1 && !still ? 1 + 0.07 * Math.sin(ballTime * 5.5) : 1;
    program.set("uBallR", radius * pulse);
    program.set("uBallShape", BALL_SHAPES[ballLook.shape] ?? 0);
    const bound = BALL_BOUNDS[ballLook.shape] ?? BALL_BOUNDS.orb;
    program.set("uBallBound", bound[0], bound[1]);
    program.set("uBallSurface", BALL_SURFACES[ballLook.surface] ?? 0);
    program.set("uBallMove", motion, still ? 0 : ballTime, ballCharge);
    // The eyes shrink to fit the ball's face, and low or high eyes move in towards its middle.
    const ballEye = Math.min(1, (BALL.eyeReach * radius) / (eyes.x + eyes.halfWide), (BALL.eyeReach * radius) / (BALL.eyeRise * radius + eyes.halfTall));
    const ballEyeY = Math.min(BALL.eyeRise * radius, Math.max(-BALL.eyeRise * radius, eyes.y * ballEye));
    program.set("uBallEye", ballEye, ballEyeY / ballEye);
    // Jelly keeps the ball wobbling; a bounce squashes it as it lands.
    const jelly = motion === 3 && !still ? 0.55 * Math.sin(ballTime * 7) * Math.min(1, melt.amount) : 0;
    const landing = motion === 2 && !still ? -0.7 * Math.pow(1 - Math.abs(Math.sin(ballTime * 3.4)), 6) : 0;
    program.set("uWobble", melt.wobble + jelly + landing);
    program.set("uClock", clock);
    // The art style (only bound when the styled shader is active or in direct WebGL mode).
    if (styled || directProgram) {
      program.set("uLook", lookId);
      program.set("uLookAmount", lookAmount);
      program.set("uLookSize", live.lookSize ?? 1);
      const ink = hexRgb(live.lookInk) ?? [0, 0, 0];
      const paper = hexRgb(live.lookPaper) ?? [1, 1, 1];
      program.set("uLookInk", ink[0], ink[1], ink[2]);
      program.set("uLookPaper", paper[0], paper[1], paper[2]);
      program.set("uLookOwn", hexRgb(live.lookInk) ? 1 : 0, hexRgb(live.lookPaper) ? 1 : 0);
    }
    // The spikes a wave has raised slide late with the head, as the colours do.
    program.set("uWaveA", wave.x, wave.y, wave.z, drawnFront(wave, layers));
    program.set("uWaveB", leaving.x, leaving.y, leaving.z, drawnFront(leaving, layers));
    // Only the spiky surface raises spikes on the ball.
    const ballSpikes = (state.ball?.surface ?? "spikes") === "spikes" ? 1 : 0;
    program.set("uSpike", BALL.spikeGap * p.spikeSize * feel.furFine, ballSpikes * radius * BALL.spikeHeight * spikiness * (0.8 + 0.2 * mind.interest) * (0.6 + 0.4 * Math.min(feel.fur, 1.5)), waveLength);

    if (renderer && ctx) {
      renderer.draw();
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(
        renderer.canvas,
        0,
        renderer.canvas.height - height,
        width,
        height,
        0,
        0,
        width,
        height,
      );
    } else if (directGl) {
      directGl.clear(directGl.COLOR_BUFFER_BIT);
      directGl.drawArrays(directGl.TRIANGLES, 0, 3);
    }
  };

  let visible = true;
  let destroyed = false;

  const schedule = () => {
    if (destroyed || raf || !visible || (typeof document !== "undefined" && document.hidden)) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  const pause = () => {
    if (!raf) return;
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const frame = (now: number) => {
    raf = 0;
    if (destroyed || !visible || (typeof document !== "undefined" && document.hidden)) return;
    // Capped, so a late first frame or a backgrounded tab cannot skip the easing.
    const dt = Math.min((now - (last || now)) / 1000, 0.1);
    last = now;
    step(dt);
    if (!destroyed && visible && !(typeof document !== "undefined" && document.hidden)) {
      raf = requestAnimationFrame(frame);
    }
  };

  const onVisibility = () => {
    if (typeof document !== "undefined" && document.hidden) pause();
    else schedule();
  };
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", onVisibility);
  }

  let observer: IntersectionObserver | null = null;
  if (ctx && typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      visible = entry.isIntersecting;
      if (visible) schedule();
      else pause();
    });
    observer.observe(canvas);
  }

  schedule();

  return {
    update(next) {
      live = next;
    },
    destroy() {
      destroyed = true;
      pause();
      observer?.disconnect();
      if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      made?.live.asked.delete(onAsked);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      window.removeEventListener("pointerup", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
    },
  };
}
