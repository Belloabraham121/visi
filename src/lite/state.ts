// Ultra-lean store for incantly-mascot/lite (zero static imports of dances, hands, accents, or lab).
import type { Activity } from "../core/activities.ts";
import type { Colours } from "../core/colours.ts";
import { SPIKINESS } from "../core/data.ts";
import type { FeelingName } from "../core/feelings.ts";
import { PAD_POINTS, feelingsWith, padFor } from "./feel.ts";
import { FIGURES, allowed, type Character, type FigureName } from "../core/parts/figure.ts";
import type { BodyName } from "../core/parts/bodies.ts";
import type { HeadName } from "../core/parts/heads.ts";
import type { MouthStyle } from "../core/mouth.ts";
import type { Pad } from "../core/types.ts";
import type { Form, IncantlyOptions, IncantlyState } from "../core/state.ts";

export type LiteMeta = {
  followPointer: boolean;
  colours?: Colours;
  coloursVersion: number;
  feelings: ReturnType<typeof feelingsWith>;
  over: number | null;
};

const META = new WeakMap<object, LiteMeta>();
export const liteMetaOf = (incantly: object) => META.get(incantly);

function resolvePair(c: { figure?: FigureName; head?: HeadName; body?: BodyName }): { head: HeadName; body: BodyName } {
  const base = c.figure ? FIGURES[c.figure] : FIGURES.visitor;
  const head = c.head ?? base.head;
  const body = c.body ?? base.body;
  if (!allowed(head, body)) throw new Error(`incantly: body "${body}" does not fit head "${head}"`);
  return { head, body };
}

function toPad(v?: FeelingName | Pad): Pad {
  if (!v) return PAD_POINTS.neutral;
  return typeof v === "string" ? padFor(v) : v;
}

export function createIncantly(options: Partial<IncantlyOptions> = {}) {
  const { head, body } = resolvePair(options);
  let state: IncantlyState = {
    head,
    body,
    restingMood: toPad(options.restingMood),
    feeling: null,
    activity: "idle",
    form: "figure",
    spikiness: options.spikiness ?? SPIKINESS,
    hands: "away",
    handsUntil: null,
    pointAt: null,
    handShape: "classic",
    ball: { shape: "orb", surface: "spikes", motion: "spin" },
    dance: null,
    routine: null,
    talkingHands: true,
    mouth: true,
    mouthStyle: "open",
  };
  const listeners = new Set<() => void>();
  const meta: LiteMeta = {
    followPointer: options.followPointer ?? true,
    colours: options.colours,
    coloursVersion: 0,
    feelings: feelingsWith(options.colours),
    over: null,
  };
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let handsTimer: ReturnType<typeof setTimeout> | null = null;

  const set = (patch: Partial<IncantlyState>) => {
    state = { ...state, ...patch };
    for (const fn of listeners) fn();
  };

  const store = {
    get state() {
      return state;
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    feel(feeling: FeelingName | Pad, opts?: { over?: number; hold?: number }) {
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = null;
      meta.over = opts?.over ?? null;
      const until = opts?.hold != null ? Date.now() + opts.hold * 1000 : null;
      set({ feeling: { ...toPad(feeling), until } });
      if (opts?.hold != null) {
        holdTimer = setTimeout(() => {
          holdTimer = null;
          set({ feeling: null });
        }, opts.hold * 1000);
      }
    },
    rest() {
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = null;
      set({ feeling: null });
    },
    character(c: Character) {
      set(resolvePair({ head: c.head ?? (c.figure ? undefined : state.head), body: c.body ?? (c.figure ? undefined : state.body), figure: c.figure }));
    },
    setColours(colours?: Colours) {
      meta.colours = colours;
      meta.feelings = feelingsWith(colours);
      meta.coloursVersion++;
      for (const fn of listeners) fn();
    },
    setSpikiness(v: number) {
      set({ spikiness: Math.max(0, Math.min(1, v)) });
    },
    form(f: Form) {
      set({ form: f });
    },
    activity(a: Activity) {
      set({ activity: a });
    },
    idle() {
      set({ activity: "idle" });
    },
    think() {
      set({ activity: "thinking" });
    },
    explain() {
      set({ activity: "explaining" });
    },
    listen() {
      set({ activity: "listening" });
    },
    speak() {
      set({ activity: "speaking" });
    },
    hands(pose: IncantlyState["hands"], opts?: { hold?: number }) {
      if (handsTimer) clearTimeout(handsTimer);
      handsTimer = null;
      const handsUntil = opts?.hold != null ? Date.now() + opts.hold * 1000 : null;
      set({ hands: pose, handsUntil });
      if (opts?.hold != null) {
        handsTimer = setTimeout(() => {
          handsTimer = null;
          set({ hands: "away", handsUntil: null });
        }, opts.hold * 1000);
      }
    },
    mouth(show: boolean) {
      set({ mouth: show });
    },
    mouthStyle(style: MouthStyle) {
      set({ mouthStyle: style });
    },
    talkingHands(on: boolean) {
      set({ talkingHands: on });
    },
    dance(name: IncantlyState["dance"]) {
      set({ dance: name, routine: null });
    },
    routine(r: IncantlyState["routine"]) {
      set({ routine: r, dance: null });
    },
    destroy() {
      if (holdTimer) clearTimeout(holdTimer);
      if (handsTimer) clearTimeout(handsTimer);
      listeners.clear();
    },
  };
  META.set(store, meta);
  return store;
}
