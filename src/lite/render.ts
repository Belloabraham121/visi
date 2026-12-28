// Ultra-lean figure renderer for incantly-mascot/lite.
// Renders 100% pixel-identical Classic WebGL frames via the shared offscreen context,
// and lazily upgrades to the full core/render.js on demand if art styles, ball morph,
// hands, or dances are activated.
import { ACTIVITY_VALUES, EASED, FEELINGS, copyFeeling, drifting, easeNumbers, feelEased, feelingAt, feelingsFor, isTalking, layered, settleFeeling, settleNumbers } from "./feel.ts";
import { blinkNow, blinking, newBlinker, newMind, seenFrom, think, towards, unitPx } from "../core/attention.ts";
import { BALL, BODY_PATCHES, BODY_SWAY, CHIN_DRAWN, DEFAULTS, DRIFT, FUR_HEIGHT, GAZE_REACH, HEAD_REACH, LEAN_ZOOM, MORPH_TIME, PACE, PALING_FULL, PATCH_BODY, POP, POP_FULL, POP_REACH } from "../core/data.ts";
import { faceFrame } from "../core/framing.ts";
import { mouthGoal } from "../core/mouth.ts";
import { HEAD_LIFT, eyeRoom, figureFor, mixFigures, tableFor, type Figure } from "../core/parts/figure.ts";
import { HEADS, SAMPLES } from "../core/parts/heads.ts";
import type { IncantlyState } from "../core/state.ts";
import type { MountOptions, Mounted } from "../core/render.ts";
import { CAT } from "../core/temperaments.ts";
import type { Pad, Size, Vec } from "../core/types.ts";
import { getLiteRenderer } from "./gl.ts";
import { liteMetaOf } from "./state.ts";

const PATCH_COUNT = 10;

const samePoint = (a: Pad, b: Pad) => a.pleasure === b.pleasure && a.arousal === b.arousal && a.dominance === b.dominance;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function needsFull(state: IncantlyState, opts: MountOptions): boolean {
  if (opts.look && opts.look !== "none" && (opts.lookAmount ?? 1) > 0) return true;
  if (state.form === "ball") return true;
  if (state.hands !== "away") return true;
  if (state.dance !== null || state.routine !== null) return true;
  return false;
}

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

export function mountLite(canvas: HTMLCanvasElement, incantly: { readonly state: IncantlyState }, options: MountOptions = {}): Mounted {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("incantly: 2D canvas is not available");
  getLiteRenderer();

  const meta = liteMetaOf(incantly);
  const follows = meta?.followPointer ?? true;
  let shown = meta ? meta.feelings : FEELINGS;
  let seenColours = meta?.coloursVersion ?? 0;
  let live = options;
  let upgraded: Mounted | null = null;
  let upgrading = false;
  let destroyed = false;

  let pointer: Vec | null = null;
  const onMove = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  const onLeave = () => { pointer = null; };
  const onUp = (e: PointerEvent) => { if (e.pointerType !== "mouse") pointer = null; };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerdown", onMove);
  window.addEventListener("pointerup", onUp);
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("blur", onLeave);

  let pair = { head: incantly.state.head, body: incantly.state.body };
  let feelings = feelingsFor(shown, HEADS[pair.head].feelings);
  let figure: Figure = figureFor(pair);
  let from = figure;
  let to = figure;
  let morph = 1;
  const bytes = new Uint8Array(SAMPLES * 3 * 4);
  let ranges = tableFor(figure, bytes);
  const outlineOwner = {};
  let outlineVersion = 1;

  let point: Pad = incantly.state.feeling ?? incantly.state.restingMood;
  const wanted = feelingAt(point, copyFeeling(FEELINGS.calm), feelings);
  const base = copyFeeling(wanted);
  const activity = { ...ACTIVITY_VALUES[incantly.state.activity] };
  const feel = copyFeeling(wanted);
  const mouthNow = mouthGoal(point, 0, incantly.state.mouthStyle);
  let mouthShow = incantly.state.mouth ? 1 : 0;
  let pop = 0;
  let popSpeed = 0;
  const ramp: number[] = [];
  const body: number[] = [];
  const patches: number[] = new Array(PATCH_COUNT * 4).fill(0);
  const flowed = { x: 0, y: 0, swirl: 0 };
  let mind = newMind();
  const blinker = newBlinker(0, CAT.blinkGap);

  let raf = 0;
  let last = 0;
  let clock = 0;
  let visible = true;

  const cleanupLite = () => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    observer?.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onMove);
    window.removeEventListener("pointerup", onUp);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("blur", onLeave);
  };

  const triggerUpgrade = () => {
    if (upgrading || upgraded || destroyed) return;
    upgrading = true;
    void import("../core/render.js").then(({ mount }) => {
      if (destroyed) return;
      cleanupLite();
      upgraded = mount(canvas, incantly, live);
    });
  };

  const step = (dt: number) => {
    const state = incantly.state;
    if (needsFull(state, live)) {
      triggerUpgrade();
      return;
    }
    const still = live.still ?? false;
    const face = live.framing === "face";
    const p = { ...DEFAULTS, ...live.params };
    if (!still) clock += dt;

    const size = { width: canvas.clientWidth, height: canvas.clientHeight };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(size.width * dpr);
    const height = Math.round(size.height * dpr);
    if (width <= 0 || height <= 0) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    if (meta && meta.coloursVersion !== seenColours) {
      seenColours = meta.coloursVersion;
      shown = meta.feelings;
      feelings = feelingsFor(shown, HEADS[pair.head].feelings);
      feelingAt(point, wanted, feelings);
      for (let i = 0; i < wanted.ramp.length; i++) base.ramp[i] = wanted.ramp[i];
      for (let i = 0; i < wanted.body.length; i++) base.body[i] = wanted.body[i];
    }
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
    }

    const target = live.target;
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
        mind.body = { x: x * CAT.body.gain, y: y * CAT.body.gain };
      }
    } else {
      const shut = blinking(blinker, clock, CAT.blinkGap);
      think(mind, follows ? seenFrom(pointer, size, lift) : null, CAT, shut ? [0, 0] : [1, 1], PACE, dt, look);
    }

    const over = meta?.over ?? EASED.over;
    const nextPoint: Pad = state.feeling ?? state.restingMood;
    if (!samePoint(point, nextPoint)) {
      const change = Math.hypot(nextPoint.pleasure - point.pleasure, nextPoint.arousal - point.arousal, nextPoint.dominance - point.dominance);
      point = nextPoint;
      feelingAt(point, wanted, feelings);
      if (!still) {
        popSpeed += POP.kick * wanted.pop * Math.min(1, change / POP_REACH) * Math.min(1, POP_FULL / over);
        if (change > 0.6) blinkNow(blinker, clock, CAT.blinkGap);
      }
    }
    const layer = ACTIVITY_VALUES[state.activity];
    if (still) {
      settleFeeling(base, wanted);
      settleNumbers(activity, layer);
      pop = 0; popSpeed = 0;
    } else {
      feelEased(base, wanted, dt, over);
      easeNumbers(activity, layer, dt, EASED.over);
      const w = 2 * Math.PI * POP.hz;
      const steps = Math.max(1, Math.ceil(dt * 120));
      for (let i = 0; i < steps; i++) {
        popSpeed += (-w * w * pop - 2 * POP.damping * w * popSpeed) * (dt / steps);
        pop += popSpeed * (dt / steps);
      }
    }
    layered(base, activity, feel);

    if (!still) {
      flowed.x += feel.flowX * dt;
      flowed.y += feel.flowY * dt;
      flowed.swirl += feel.swirl * dt;
    }
    const bounce = feel.bounce * Math.abs(Math.sin(clock * 5.2));
    const tremble = feel.tremble * Math.sin(clock * 41) * (0.6 + 0.4 * Math.sin(clock * 7.3));
    const dart = feel.dart * Math.tanh(5 * Math.sin(clock * 2.3)) * (0.75 + 0.25 * Math.sin(clock * 0.9));
    const stretch = Math.exp(0.16 * pop + 0.05 * bounce);

    const renderer = getLiteRenderer();
    const program = renderer.begin(width, height);
    renderer.syncOutline(outlineOwner, outlineVersion, ranges.width, ranges.height, ranges.bytes);

    const range = (figure.turn * Math.PI) / 180;
    const headX = mind.head.x;
    const yaw = headX * range;
    program.set("uRes", width, height);
    program.set("uRange", ranges.headRange, ranges.bodyRange);
    program.set("uHead", figure.wide, figure.half, figure.pivot, figure.depth);
    program.set("uDrift", figure.drift * figure.wide);
    program.set("uBody", figure.top, figure.base, figure.neck, figure.widest);
    program.set("uTurn", yaw, mind.head.y * range * 0.6 - feel.nod, mind.tilt + feel.roll);
    program.set("uOpen", mind.openLeft, mind.openRight);
    const gazeX = (mind.gaze.x + feel.gazeX + dart) * GAZE_REACH.x * figure.wide;
    const gazeY = (mind.gaze.y + feel.gazeY + 0.3 * dart) * GAZE_REACH.y * figure.half;
    program.set("uGaze", gazeX, gazeY);
    program.set("uSway", mind.body.x * BODY_SWAY);
    program.set("uReach", headX * HEAD_REACH.x + 0.0035 * tremble, mind.head.y * HEAD_REACH.y + feel.lift + 0.016 * bounce + 0.02 * pop);
    program.set("uZoom", 1 + LEAN_ZOOM * CAT.leanIn * mind.interest + feel.lean);

    const eyes = figure.eyes;
    const widest = feel.eyeSize * feel.eyeWide * (1 + Math.max(feel.uneven, 0));
    program.set("uEye", eyes.x, eyes.y, eyes.halfWide, eyes.halfTall);
    program.set("uPill", eyes.pill);
    program.set("uEyeSize", feel.eyeSize * Math.min(1, eyeRoom(figure, Math.abs(gazeX)) / Math.max(widest, 1e-3)));
    program.set("uEyeForm", feel.eyeWide, feel.eyeTall, ((eyes.swing * feel.eyeTilt - eyes.tilt) * Math.PI) / 180, feel.uneven);
    program.set("uLids", feel.lidTop, feel.lidTopLean, feel.lidBottom, feel.lidBottomLean);

    const spikiness = clamp01(state.spikiness);
    const paling = Math.min(1, spikiness / PALING_FULL);
    program.set("uFur", FUR_HEIGHT * p.fur * feel.fur * spikiness);
    program.set("uShow", paling, paling);
    program.set("uRag", feel.furRag);
    const headWide = feel.headWide / Math.sqrt(stretch);
    const headTall = feel.headTall * stretch;
    program.set("uWide", headWide, feel.shoulders);

    const goal = mouthGoal(point, isTalking(state.activity) ? (still ? 0.5 : 0) : 0, state.mouthStyle);
    if (still) Object.assign(mouthNow, goal);
    else {
      const slow = 1 - Math.exp(-6 * dt);
      for (const k of ["open", "stretch", "curve", "round", "lines", "press"] as const) mouthNow[k] += (goal[k] - mouthNow[k]) * slow;
    }
    mouthShow += ((state.mouth ? 1 : 0) - mouthShow) * (still ? 1 : 1 - Math.exp(-8 * dt));
    const drop = (eyes.halfTall * 1.15 + 0.17 * figure.half) * headTall;
    program.set("uMouth", mouthNow.open, mouthNow.curve, eyes.x * headWide * 0.62 * (1 + 0.14 * mouthNow.stretch), mouthShow);
    program.set("uMouthForm", mouthNow.round, mouthNow.lines, drop, mouthNow.press);
    program.set("uChin", clamp01((p.chin + feel.chin - CHIN_DRAWN) / (1 - CHIN_DRAWN)));
    program.set("uTall", headTall);
    program.set("uSag", feel.sag - 0.012 * bounce);

    program.set("uFlowed", flowed.x, flowed.y, flowed.swirl);
    const flowSize = Math.hypot(feel.flowX, feel.flowY) || 1;
    program.set("uFlow", feel.flowX / flowSize, feel.flowY / flowSize, feel.swirl);
    program.setList("uRamp", 3, drifting(feel.ramp, clock, DRIFT.swing, ramp, feel.hue));
    program.setList("uPatchColor", 3, drifting(feel.body, clock + 40, DRIFT.swing, body, feel.hue));
    const patchSize = Math.sqrt(Math.min(1.2, figure.widest / PATCH_BODY));
    for (let i = 0; i < BODY_PATCHES.length; i++) {
      const patch = BODY_PATCHES[i];
      patches[i * 4] = patch.x * figure.widest + DRIFT.wander * Math.sin(flowed.x * 1.3 + flowed.swirl * 0.8 + i * 2.1);
      patches[i * 4 + 1] = figure.top - patch.depth + DRIFT.wander * Math.sin(flowed.y * 1.3 + flowed.swirl * 0.8 + i * 1.7 + 1.57);
      patches[i * 4 + 2] = patch.radius * patchSize;
    }
    program.setList("uPatch", 4, patches);
    program.set("uSlide", DRIFT.slide);
    program.set("uGlow", p.glow * feel.glow);
    program.set("uSoft", p.soft);
    program.set("uBreath", Math.sin(clock * 1.3));
    const radius = BALL.radius * p.ballSize;
    const framing = face ? faceFrame(size, figure, { amount: 0, radius, feel: feel as any, spikiness }) : null;
    program.set("uFace", face ? 1 : 0);
    program.set("uUnit", (framing?.unit ?? unitPx(size)) * dpr);
    program.set("uLift", framing?.lift ?? HEAD_LIFT);
    program.set("uBallR", radius);
    program.set("uWaveA", 0, 1, 0, -5);
    program.set("uWaveB", 0, 1, 0, -5);
    program.set("uSpike", BALL.spikeGap * p.spikeSize * feel.furFine, 0, p.waveLength * feel.furLength);

    renderer.draw();
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(renderer.canvas, 0, renderer.canvas.height - height, width, height, 0, 0, width, height);
  };

  const schedule = () => {
    if (destroyed || upgraded || raf || !visible || document.hidden) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  const pause = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
  const frame = (now: number) => {
    raf = 0;
    if (destroyed || upgraded || !visible || document.hidden) return;
    const dt = Math.min((now - (last || now)) / 1000, 0.1);
    last = now;
    step(dt);
    if (!destroyed && !upgraded && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const onVisibility = () => { if (document.hidden) pause(); else schedule(); };
  document.addEventListener("visibilitychange", onVisibility);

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
      else if (needsFull(incantly.state, next)) triggerUpgrade();
    },
    destroy() {
      destroyed = true;
      if (upgraded) upgraded.destroy();
      else cleanupLite();
    },
  };
}
