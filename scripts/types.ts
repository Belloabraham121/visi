// Type checks for presets, `load`, `accent`, `voice` and `feel`. `tsc --noEmit` reads this file. Nothing runs it.
import type { ComponentProps, RefObject } from "react";
import { createIncantly, expressTool, useIncantly, Incantly, type AccentName, type IncantlyStore } from "incantly-mascot";

const incantly = createIncantly({
  figure: "visitor",
  restingMood: "calm",
  presets: {
    greeting: { feeling: "delighted", hold: 2 },
    searching: { activity: "working", spikiness: 0.6 },
    guard: { figure: "sentinel" },
  },
});

// A preset's name, an object of the same shape and a whole state all load.
incantly.load("greeting");
incantly.load({ feeling: { pleasure: 0.5, arousal: 0, dominance: 0 }, activity: "listening" });
incantly.load(incantly.state);

// @ts-expect-error No preset has this name.
incantly.load("farewell");
// @ts-expect-error A preset has no part with this name.
incantly.load({ mood: "calm" });

// A incantly made without presets takes an object and no name.
const plain = createIncantly({ figure: "visitor", restingMood: "calm" });
plain.load({ spikiness: 0.2 });
// @ts-expect-error It has no presets.
plain.load("greeting");

createIncantly({
  figure: "visitor",
  restingMood: "calm",
  // @ts-expect-error No feeling has this name.
  presets: { greeting: { feeling: "happy" } },
});

// The resting mood can be left out.
const resting = createIncantly({ figure: "flame" });

// An accent by kind, with its settings, or with no kind.
resting.accent("hard-nod");
resting.accent("glance", { side: "left", size: 1.5, speed: 0.8 });
resting.accent("hard-nod", { lead: 0.3 });
resting.accent();
const kind: AccentName = "look-away";
resting.accent(kind);
// @ts-expect-error No accent has this name.
resting.accent("wink");
// @ts-expect-error The side is left or right.
resting.accent("shake", { side: 1 });
// @ts-expect-error An accent has no setting with this name.
resting.accent("shake", { strength: 2 });

// The voice's loudness, or null to hand it back.
resting.voice(0.4);
resting.voice(null);
// @ts-expect-error The voice takes a number or null.
resting.voice("loud");

// A feeling with how long its change takes.
resting.feel("docile", { over: 1.2, hold: 3 });
resting.feel("delighted", { settleMotion: true });
resting.feel({ pleasure: 0.7, arousal: 0.6, dominance: 0.1 }, { settleMotion: false, over: 1.2 });
// @ts-expect-error Motion settling is an opt-in flag.
resting.feel("angry", { settleMotion: 2 });
// @ts-expect-error The old Tall head is gone.
createIncantly({ head: "tall", body: "slight" });

// A incantly with presets goes wherever a incantly goes.
export const anyIncantly: IncantlyStore = incantly;
export const express = expressTool(incantly);
export const useActivity = () => useIncantly(incantly).activity;

// Each view can look at a different target.
type View = ComponentProps<typeof Incantly>;
declare const button: RefObject<HTMLButtonElement | null>;
const element: View = { incantly, target: button, framing: "face" };
const point: View = { incantly, target: { x: -0.5, y: 0 }, framing: "bust" };
const cleared: View = { incantly, target: null };
// @ts-expect-error Framing is explicit.
const auto: View = { incantly, framing: "auto" };
// @ts-expect-error The target must be a point or a ref to an element.
const invalid: View = { incantly, target: "#choice" };
// @ts-expect-error The old prop was renamed.
const removed: View = { incantly, pose: { x: 0, y: 0 } };
