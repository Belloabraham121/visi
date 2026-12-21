// The tool a language model calls to show a feeling, and a gesture, a hand pose or a dance with it.
// The model gives the feeling as three numbers: pleasure, arousal and dominance.
// Plain data and one function, so it fits any platform that lets a model call
// tools. No React, no DOM, no network.
import { ACCENT_NAMES, LISTENING_ACCENTS, canAccent, type AccentName } from "./accents.ts";
import { FEELING_NAMES, type FeelingName } from "./feelings.ts";
import { PAD_POINTS, clampPad, nearestFeeling } from "./pad.ts";
import { POSES, POSE_NAMES, type PoseName } from "./hands.ts";
import { DANCES, DANCE_NAMES, ROUTINES, ROUTINE_NAMES, type DanceName, type RoutineName } from "./dances.ts";
import type { IncantlyStore } from "./state.ts";

/** A name as the model wrote it: the exact name if it is one of `names`, else the name's own spelling ("Thumbs up" is "thumbs-up"). */
/** Poses that are a quick sign: made for MOMENT_HOLD seconds, then the hands drop by themselves. */
export const MOMENT_POSES = ["wave", "thumbs-up", "thumbs-down", "ok", "peace", "shaka", "cheer", "clap", "count", "fist", "your-turn", "a-little", "palms-up", "cover-mouth", "facepalm"] as const;
export const MOMENT_HOLD = 2.5;

const named = (value: unknown, names: readonly string[]) => {
  if (typeof value !== "string") return value;
  if (names.includes(value)) return value;
  const trimmed = value.trim();
  if (names.includes(trimmed)) return trimmed;
  return trimmed.toLowerCase().replace(/[\s_]+/g, "-");
};

/** What each named feeling is, in words. The tool's description gives each one with its point, as landmarks for the model. */
const MEANINGS: Record<FeelingName, string> = {
  calm: "at rest",
  warm: "fond or friendly",
  curious: "interested and wanting to know more",
  unsure: "doubtful or hesitant",
  delighted: "very pleased",
  startled: "caught by a sudden surprise",
  angry: "cross or frustrated",
  deflated: "let down or sorry",
  docile: "meek and willing",
  disdainful: "cool and unimpressed",
  neutral: "plain, with no feeling in particular",
  playful: "cheeky, joking or having fun",
  proud: "pleased with what was done",
  sleepy: "tired and slow",
  focused: "concentrating hard",
  sad: "unhappy or sorry for someone",
};

/** What each gesture is, in words a model can choose by. */
const MOVES: Record<AccentName, string> = {
  "up-nod": "a lift of the head, bright or asking",
  "hard-nod": "a firm nod on the word that matters most",
  "soft-nod": "a gentle nod, agreeing or thoughtful",
  "small-beat": "a small nod on a lesser stress",
  "eye-lead": "the eyes drop and the head follows, a new thought",
  "body-lift": "a breath in before an excited word",
  reverse: "a lean to one side, a change of mind",
  gap: "a short stop before the most important word",
  hold: "stillness after a line that matters",
  take: "a start of surprise",
  shake: "a shake of the head, no or not at all",
  tilt: "a tilt of the head, a question, doubt or fondness",
  "look-away": "a look away while thinking",
  glance: "a glance to one side, this one or that one",
  "lean-in": "a lean towards the user, interest or care",
  bounce: "two happy hops, joy or a win",
  wiggle: "a loose side to side rock, playful or silly",
  "double-nod": "two quick nods, yes exactly",
  sigh: "a slow breath out, tired or sympathetic",
  peek: "a lean and look down at the work",
};

/** The three numbers, and what each end of each one means. */
const AXES = {
  pleasure: "How pleasant the feeling is, from -1 (unhappy) to 1 (happy).",
  arousal: "How stirred up it is, from -1 (still and slow) to 1 (alert and excited).",
  dominance: "How in command it is, from -1 (yielding, overwhelmed) to 1 (sure, in control).",
} as const;
const AXIS_NAMES = ["pleasure", "arousal", "dominance"] as const;

/** The shortest and longest a held feeling lasts, in seconds. */
const HOLD = { least: 0.3, most: 60 } as const;

export type ExpressTool = {
  name: string;
  /** Tells the model what the tool does and when to call it. */
  description: string;
  /** The input as JSON Schema. */
  schema: {
    type: "object";
    properties: {
      pleasure: { type: "number"; description: string };
      arousal: { type: "number"; description: string };
      dominance: { type: "number"; description: string };
      hold: { type: "number"; description: string };
      gesture: { type: "string"; enum: string[]; description: string };
      hands: { type: "string"; enum: string[]; description: string };
      dance: { type: "string"; enum: string[]; description: string };
    };
    required: ["pleasure", "arousal", "dominance"];
    additionalProperties: false;
  };
  /** Takes what the model sent and shows it. It never throws. The line it returns goes back to the model as the tool's result. */
  run: (input: unknown) => string;
};

/** The `express` tool for one incantly. */
export function expressTool(incantly: IncantlyStore): ExpressTool {
  const landmarks = FEELING_NAMES.map((name) => `${name} (${MEANINGS[name]}) at ${PAD_POINTS[name].pleasure}, ${PAD_POINTS[name].arousal}, ${PAD_POINTS[name].dominance}`).join("; ");
  const needed = `"pleasure", "arousal" and "dominance" must each be a number from -1 to 1.`;
  const gestures = [...ACCENT_NAMES];
  const listening = `While listening, choose from ${LISTENING_ACCENTS.join(", ")}.`;
  const moves = gestures.map((name) => `${name} (${MOVES[name]})`).join(", ");
  const gestured = (value: unknown): value is AccentName => (gestures as string[]).includes(value as string);
  // Read when the tool is made, so poses added in a studio are offered too.
  const poses = [...POSE_NAMES];
  const posed = (value: unknown): value is PoseName => (poses as string[]).includes(value as string);
  const poseWords = poses.map((name) => `${name} (${POSES[name].means})`).join(", ");
  const dances = ["stop", ...DANCE_NAMES, ...ROUTINE_NAMES];
  const danceWords = DANCE_NAMES.map((name) => `${name} (${DANCES[name].means})`).join(", ");
  const routineWords = ROUTINE_NAMES.map((name) => `${name} (${ROUTINES[name].map((s) => s.dance).join(", then ")})`).join(", ");

  // Each returns the line it adds to the tool's result.
  const gestureFrom = (gesture: unknown) => {
    if (!gestured(gesture)) {
      const available = incantly.state.activity === "listening" ? LISTENING_ACCENTS : gestures;
      return `No gesture was made. "gesture" must be one of ${available.join(", ")}.`;
    }
    if (incantly.state.form !== "figure") return "No gesture was made. The ball cannot gesture.";
    if (!canAccent(incantly.state.activity, gesture)) {
      const why = incantly.state.activity === "listening" ? listening : "Gestures show only while speaking or listening.";
      return `No gesture was made. ${why}`;
    }
    try {
      incantly.accent(gesture);
    } catch {
      return "No gesture was made.";
    }
    return `Made the gesture ${gesture}.`;
  };
  const danceFrom = (dance: unknown) => {
    try {
      if (dance === "stop") {
        const was = incantly.state.dance !== null || incantly.state.routine !== null;
        incantly.dance(null);
        return was ? "Stopped dancing." : "Was not dancing.";
      }
      if ((DANCE_NAMES as unknown[]).includes(dance)) {
        incantly.dance(dance as DanceName);
        return `Dancing ${dance}.`;
      }
      if ((ROUTINE_NAMES as unknown[]).includes(dance)) {
        incantly.routine(dance as RoutineName);
        return `Dancing the routine ${dance}.`;
      }
    } catch {
      return "No dance was started.";
    }
    return `No dance was started. "dance" must be stop or one of ${[...DANCE_NAMES, ...ROUTINE_NAMES].join(", ")}.`;
  };
  const handsFrom = (pose: unknown) => {
    if (!posed(pose)) return `The hands did not change. "hands" must be one of ${poses.join(", ")}.`;
    // A quick sign (a wave, a thumbs-up) is made for a moment and then the hands drop on their own.
    const moment = (MOMENT_POSES as readonly string[]).includes(pose);
    try {
      incantly.hands(pose, moment ? { hold: MOMENT_HOLD } : undefined);
    } catch {
      return "The hands did not change.";
    }
    // A quick sign drops after a moment, so it is gone by the time a ball or a dance is over.
    const later = (when: string) => (moment ? `${pose} is a quick sign and drops after ${MOMENT_HOLD} seconds, so it will not show ${when}.` : `Set the hands to ${pose}. They show ${when}.`);
    if (incantly.state.form !== "figure") return later("when the figure comes back from the ball");
    if (incantly.state.dance !== null || incantly.state.routine !== null) return later("when the dance stops");
    return `Hands: ${pose}.`;
  };

  return {
    name: "express",
    description: `Shows how you feel on your face in the interface, and a gesture, a hand pose or a dance with it if you give one. The user sees it at once. Call it when your feeling changes. Keep writing your reply as usual. You give the feeling as three numbers, each from -1 to 1: pleasure, arousal and dominance, in that order. These feelings sit at these points, and a point between them shows a blend: ${landmarks}.`,
    schema: {
      type: "object",
      properties: {
        pleasure: { type: "number", description: AXES.pleasure },
        arousal: { type: "number", description: AXES.arousal },
        dominance: { type: "number", description: AXES.dominance },
        hold: { type: "number", description: `Seconds to show it before the face returns to its resting mood, from ${HOLD.least} to ${HOLD.most}. Leave it out to keep the feeling until the next call.` },
        gesture: { type: "string", enum: gestures, description: `One small movement made now. While speaking, choose any gesture. ${listening} Leave it out in other activities, in ball form or for no gesture. The gestures are ${moves}.` },
        hands: { type: "string", enum: poses, description: `What the hands do. Quick signs (${MOMENT_POSES.join(", ")}) last ${MOMENT_HOLD} seconds and then the hands drop by themselves, so send one as you say the words it goes with. Other poses stay until you send another. Send "away" to clear one: the hands go down, and while you speak they move with your voice again. Leave it out to keep the hands as they are. While dancing, the dance moves the hands. The poses are ${poseWords}.` },
        dance: { type: "string", enum: dances, description: `Starts a dance or a routine, which keeps going until you send "stop". Use it for real joy, a celebration, or when the user asks you to dance; leave it out otherwise. A dance moves the whole body and both hands to a beat. The dances are ${danceWords}. The routines play dances one after another and loop: ${routineWords}.` },
      },
      required: ["pleasure", "arousal", "dominance"],
      additionalProperties: false,
    },
    run(input) {
      // A model can send anything: a string of JSON, a number as text, a missing field.
      let sent: unknown = input;
      if (typeof sent === "string") {
        try {
          sent = JSON.parse(sent);
        } catch {
          sent = null;
        }
      }
      const fields = sent && typeof sent === "object" ? (sent as Record<string, unknown>) : {};
      const given = AXIS_NAMES.map((axis) => (typeof fields[axis] === "string" && fields[axis].trim() !== "" ? Number(fields[axis]) : fields[axis]));
      if (!given.every((value): value is number => typeof value === "number" && Number.isFinite(value))) return `No feeling was shown. ${needed}`;
      // A number past either end is brought back to it.
      const feeling = clampPad({ pleasure: given[0], arousal: given[1], dominance: given[2] });
      const asked = typeof fields.hold === "string" ? Number(fields.hold) : fields.hold;
      const hold = typeof asked === "number" && Number.isFinite(asked) ? Math.min(HOLD.most, Math.max(HOLD.least, asked)) : undefined;
      try {
        incantly.feel(feeling, hold === undefined ? undefined : { hold });
      } catch {
        return "No feeling was shown. The face could not be changed.";
      }
      const at = `pleasure ${feeling.pleasure}, arousal ${feeling.arousal}, dominance ${feeling.dominance}, nearest to ${nearestFeeling(feeling)}`;
      const showing = hold === undefined ? `Showing ${at}.` : `Showing ${at}, for ${hold} seconds.`;
      // A gesture, a hand pose and a dance are extra. A wrong one leaves the feeling shown and the others made.
      const said = [showing];
      const given_ = (value: unknown) => value !== undefined && value !== null && value !== "";
      if (given_(fields.gesture)) said.push(gestureFrom(named(fields.gesture, gestures)));
      // The dance comes first: dancing takes the figure out of the ball, and while it dances it moves the hands itself.
      if (given_(fields.dance)) said.push(danceFrom(named(fields.dance, dances)));
      if (given_(fields.hands)) said.push(handsFrom(named(fields.hands, poses)));
      return said.join(" ");
    },
  };
}
