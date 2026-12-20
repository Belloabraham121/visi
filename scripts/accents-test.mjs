// Runs the accents in Node and prints what they give as numbers: each nod's phases, where each main beat lands,
// the size and speed under each feeling, and that every number ends at rest.
// Usage: node scripts/accents-test.mjs
const dir = new URL("../src/core/", import.meta.url);
const { ACCENT, ACCENTS, ACCENT_FULL, ACCENT_NAMES, FOLLOW, accentBlink, accentFeel, accentLayers, accentLead, accentPrepare, accentTravel, accentWindUp, accented, accenting, askAccent, babble, dueAccents, fireAccent, newAccents, newLayers, voicing } = await import(new URL("accents.ts", dir));
const { drawnFlow, drawnFront, speakingStep, waveShape } = await import(new URL("follow-through.ts", dir));
const { layered } = await import(new URL("activities.ts", dir));
const { newMelt } = await import(new URL("melt.ts", dir));
const { PAD_POINTS } = await import(new URL("pad.ts", dir));
const { FEELINGS: LOOKS, copyFeeling } = await import(new URL("feelings.ts", dir));
const feelingFor = (name) => LOOKS[name];

let failed = 0;
const check = (what, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail === "" ? "" : `: ${detail}`}`);
};
const ms = (seconds) => Math.round(1000 * seconds);
const fixed = (value, places = 3) => Number(value.toFixed(places));
const STEP = 1 / 240;
const FEELINGS = ["neutral", "angry", "delighted", "calm", "deflated"];
/** Seconds after firing at which a kind's head starts its stroke: its wait, then its preparation. */
const strokeAt = (kind, feel) => ACCENTS[kind].lag.head / ACCENT.fps + accentPrepare(kind, feel);
/** The head's own number for a kind: its roll or its turn for one that goes sideways, its nod for the rest. */
const SIDEWAYS = { reverse: "roll", tilt: "roll", shake: "turn", "look-away": "turn", glance: "turn" };
const headOf = (kind) => SIDEWAYS[kind] ?? "nod";

/** Fires one accent from rest with no variation and records every number at each step for `seconds`. */
function run(kind, feel, grand = 1, seconds = 6) {
  const state = newAccents();
  fireAccent(state, kind, feel, null, grand);
  const frames = [];
  for (let t = STEP; t <= seconds; t += STEP) {
    accenting(state, STEP);
    frames.push({ t, ...Object.fromEntries(Object.entries(state.springs).map(([channel, spring]) => [channel, spring.value])) });
  }
  return { state, frames };
}

/** A kind's phases under a feeling, in seconds after firing: where the head sets off, where its stroke starts, its low or turning point, and where it is nine tenths back. */
function phases(kind, feel) {
  const accent = ACCENTS[kind];
  const { speed } = accentFeel(feel);
  const channel = headOf(kind);
  const { frames } = run(kind, feel);
  const setOff = accent.lag.head / ACCENT.fps;
  const stroke = (accent.lag.head + accent.stroke.at / speed) / ACCENT.fps;
  const way = Math.sign(accent.moves[channel].reduce((most, moment) => (Math.abs(moment.to) > Math.abs(most) ? moment.to : most), 0));
  const after = frames.filter((frame) => frame.t >= stroke);
  const low = after.reduce((most, frame) => (way * frame[channel] > way * most[channel] ? frame : most));
  const back = after.find((frame) => frame.t > low.t && Math.abs(frame[channel]) <= 0.1 * Math.abs(low[channel]));
  return { setOff, stroke, low: low.t, back: back.t, depth: low[channel] / ACCENT_FULL[channel] };
}

// The size and speed under each feeling.
{
  const rows = FEELINGS.map((name) => ({ name, ...accentFeel(PAD_POINTS[name]) }));
  console.log(`size and speed: ${rows.map((row) => `${row.name} ${fixed(row.size, 2)} × ${fixed(row.speed, 2)}`).join(", ")}`);
  const of = Object.fromEntries(rows.map((row) => [row.name, row]));
  check("Neutral is 1 and 1", of.neutral.size === 1 && of.neutral.speed === 1);
  check("high arousal is 1.8 times the size and twice as fast", [of.angry, of.delighted].every((row) => Math.abs(row.size - 1.8) < 1e-9 && Math.abs(row.speed - 2) < 1e-9));
  check("Deflated is 1.4 times the size and slow", Math.abs(of.deflated.size - 1.4) < 1e-9 && of.deflated.speed < 0.75, fixed(of.deflated.speed, 3));
  check("Calm keeps Neutral's size and is slow", of.calm.size === 1 && of.calm.speed < 0.75, fixed(of.calm.speed, 3));
}

// The nods' phases at Neutral, against spoken nods: about 165 ms of preparation, a stroke of 120 to 220 ms, 230 to 250 ms of return.
{
  for (const kind of ["up-nod", "hard-nod", "soft-nod"]) {
    const at = phases(kind, PAD_POINTS.neutral);
    const prepare = at.stroke - at.setOff;
    const stroke = at.low - at.stroke;
    const back = at.back - at.low;
    check(`${kind} at Neutral: prepare ${ms(prepare)} ms, stroke ${ms(stroke)} ms, return ${ms(back)} ms, whole ${ms(at.back - at.setOff)} ms`, Math.abs(prepare - 0.165) < 0.01 && stroke >= 0.12 && stroke <= 0.22 && back >= 0.23 && back <= 0.25, `the head goes ${fixed(at.depth, 2)} of full size`);
  }
  for (const kind of ["small-beat", "eye-lead"]) {
    const at = phases(kind, PAD_POINTS.neutral);
    check(`${kind} at Neutral: no preparation by the head, stroke ${ms(at.low - at.stroke)} ms, return ${ms(at.back - at.low)} ms, whole ${ms(at.back - at.setOff)} ms`, at.low - at.stroke <= 0.22 && (kind !== "small-beat" || at.back - at.setOff < 0.35));
  }
}

// Each accent's beat is the head's low or turning point, under a slow feeling and a fast one too.
// A head that reaches its place and waits there has no one low point. The test is that the head is at its extreme on the beat.
// The kind that leans sideways holds its lean, and its beat is the moment the flip is nine tenths over.
{
  for (const name of ["neutral", "angry", "deflated"]) {
    const feel = PAD_POINTS[name];
    const rows = ACCENT_NAMES.filter((kind) => ACCENTS[kind].beat !== null).map((kind) => {
      const channel = headOf(kind);
      const lead = accentLead(kind, feel);
      const { frames } = run(kind, feel);
      const at = frames.find((frame) => frame.t >= lead);
      if (ACCENTS[kind].stroke.way === 0) {
        const from = frames.findLast((frame) => frame.t <= (ACCENTS[kind].lag.head + ACCENTS[kind].stroke.at / accentFeel(feel).speed) / ACCENT.fps)?.[channel] ?? 0;
        const most = frames.reduce((top, frame) => Math.max(top, frame[channel]), 0);
        const done = frames.find((frame) => frame[channel] >= from + 0.9 * (most - from));
        return { kind, gap: done.t - lead, share: (at[channel] - from) / (most - from) };
      }
      const low = phases(kind, feel);
      return { kind, gap: low.low - lead, share: at[channel] / ACCENT_FULL[channel] / low.depth };
    });
    check(`beats at ${name}: on its beat each head is within 3% of its extreme, or nine tenths through its flip`, rows.every((row) => row.share >= (ACCENTS[row.kind].stroke.way === 0 ? 0.88 : 0.97) && row.share <= 1.001), rows.map((row) => `${row.kind} ${fixed(row.share, 3)} (extreme ${ms(row.gap)} ms from the beat)`).join(", "));
  }
  console.log(`     lead in ms at Deflated, Neutral, Angry: ${ACCENT_NAMES.map((kind) => `${kind} ${["deflated", "neutral", "angry"].map((name) => ms(accentLead(kind, PAD_POINTS[name]))).join("/")}`).join(", ")}`);
}

// Every number ends exactly at rest, and at rest the drawn feeling is the eased feeling.
{
  const base = copyFeeling(feelingFor("warm"));
  const out = copyFeeling(base);
  const same = (a, b) => Object.keys(a).every((key) => (Array.isArray(a[key]) ? a[key].every((value, index) => value === b[key][index]) : a[key] === b[key]));
  check("with no accent fired the drawn feeling is the eased feeling", same(accented(base, newAccents(), out), base));
  let rested = true;
  let longest = 0;
  for (const name of FEELINGS) {
    for (const grand of [0, 1, 5]) {
      for (const kind of ACCENT_NAMES) {
        const { state, frames } = run(kind, PAD_POINTS[name], grand, 12);
        const still = Object.values(state.springs).every((spring) => spring.value === 0 && spring.speed === 0);
        if (!still || !same(accented(base, state, out), base)) {
          rested = false;
          console.log(`     not at rest: ${kind} at ${name}, size ${grand}`);
        }
        const last = frames.findLast((frame) => Object.entries(frame).some(([key, value]) => key !== "t" && value !== 0));
        longest = Math.max(longest, last ? last.t : 0);
      }
    }
  }
  check("every kind ends exactly at rest at five feelings, at size 0, 1 and 5", rested, `the longest is at rest ${fixed(longest, 2)} s after firing`);
}

/** Fires one accent from rest with no variation and records the head's travel, the trail and the layers at each step. */
function trailed(kind, feel, grand = 1, seconds = 12) {
  const state = newAccents();
  const layers = newLayers();
  fireAccent(state, kind, feel, null, grand);
  const frames = [];
  for (let t = STEP; t <= seconds; t += STEP) {
    accenting(state, STEP);
    const { down, across } = accentTravel(state);
    accentLayers(state, layers);
    frames.push({ t, head: Math.hypot(down, across), trail: Math.hypot(state.trail.x, state.trail.y), ...layers, colour: Math.hypot(layers.flowX, layers.flowY), taller: layers.fur - 1, slide: Math.hypot(layers.slideX, layers.slideY) });
  }
  return { state, layers, frames };
}
const peak = (frames, key) => frames.reduce((most, frame) => (Math.abs(frame[key]) > Math.abs(most[key]) ? frame : most));
const MOVING = ACCENT_NAMES.filter((kind) => ACCENTS[kind].stroke);

// The follow-through: with no accent it is nothing, it peaks after the head, and it ends exactly at rest.
{
  const state = newAccents();
  accenting(state, 1);
  const layers = accentLayers(state, newLayers());
  const flowed = { x: 12.3456789, y: -7.654321, swirl: 3.14159 };
  const drawn = drawnFlow(flowed, layers, { x: 0, y: 0, swirl: 0 });
  check("with no accent fired the colours are drawn where they have travelled to, exactly", layers.flowX === 0 && layers.flowY === 0 && layers.swirl === 0 && drawn.x === flowed.x && drawn.y === flowed.y && drawn.swirl === flowed.swirl);
  const wave = { x: 0.3123, y: -0.9, z: 0.1, front: 0.4567891 };
  check("with no accent fired the spikes keep their height and the waves' fronts their place, exactly", layers.fur === 1 && 0.0123456 * layers.fur === 0.0123456 && drawnFront(wave, layers) === wave.front);
  const rows = MOVING.map((kind) => {
    const { frames } = trailed(kind, PAD_POINTS.neutral);
    // The kind that leans sideways holds its lean. Its head's moment is its beat, with the flip nine tenths over.
    // Lean in holds its place too.
    const head = ACCENTS[kind].stroke.way === 0 || kind === "lean-in" ? frames.find((frame) => frame.t >= accentLead(kind, PAD_POINTS.neutral)) : peak(frames, "head");
    const trail = peak(frames, "trail");
    const colour = peak(frames, "colour");
    // Past rest: the trail on the far side of 0 from its peak.
    const taller = peak(frames, "taller");
    const slide = peak(frames, "slide");
    return { kind, lag: trail.t - head.t, colourLag: colour.t - head.t, furLag: taller.t - head.t, slideLag: slide.t - head.t, head: head.head, trail: trail.trail, colour: colour.colour, taller: taller.taller, slide: slide.slide, dip: Math.min(...frames.map((frame) => frame.taller)) };
  });
  check("the spikes' height and their slide peak after the head, for every kind that moves it", rows.every((row) => row.furLag > 0 && row.slideLag > 0), rows.map((row) => `${row.kind} ${ms(row.furLag)} and ${ms(row.slideLag)} ms`).join(", "));
  console.log(`     at Neutral, size 1, the spikes stand taller by, dip under by, slide by (radii): ${rows.map((row) => `${row.kind} ${fixed(row.taller, 3)}, ${fixed(-row.dip, 3)}, ${fixed(row.slide, 3)}`).join(" | ")}`);
  check("the trail and the colours peak after the head, for every kind that moves it", rows.every((row) => row.lag > 0 && row.colourLag > 0), rows.map((row) => `${row.kind} ${ms(row.lag)} ms (${fixed(row.lag * ACCENT.fps, 1)} frames)`).join(", "));
  console.log(`     at Neutral, size 1, the head travels, the trail reaches, the colours slide: ${rows.map((row) => `${row.kind} ${fixed(row.head, 2)}, ${fixed(row.trail, 2)}, ${fixed(row.colour, 3)}`).join(" | ")}`);
  let rested = true;
  let most = 0;
  const fur = { most: 0, least: 0, slide: 0 };
  const atRest = newLayers();
  for (const name of FEELINGS) {
    for (const grand of [0, 1, 5]) {
      for (const kind of ACCENT_NAMES) {
        const { state, layers, frames } = trailed(kind, PAD_POINTS[name], grand);
        most = Math.max(most, peak(frames, "colour").colour);
        for (const frame of frames) {
          fur.most = Math.max(fur.most, frame.taller);
          fur.least = Math.min(fur.least, frame.taller);
          fur.slide = Math.max(fur.slide, frame.slide);
        }
        if (Object.values(state.trail).some((value) => value !== 0) || Object.values(state.swell).some((value) => value !== 0) || Object.keys(atRest).some((key) => layers[key] !== atRest[key])) rested = false;
      }
    }
  }
  check("the trail, the swell and every layer end exactly at rest at five feelings, at size 0, 1 and 5", rested);
  check(`the colour slide stays under ${FOLLOW.colourMost[1]} at size 5`, most < FOLLOW.colourMost[1], `at most ${fixed(most)}`);
  check("at size 5 the spikes stand at most twice as tall and at least half as tall, and slide under 0.35 radii", fur.most < 1 && fur.least > -0.5 && fur.slide < 0.35, `${fixed(1 + fur.most)} times, ${fixed(1 + fur.least)} times, ${fixed(fur.slide)} radii`);
  const hard = trailed("hard-nod", PAD_POINTS.neutral).frames;
  const low = peak(hard, "trail");
  const past = hard.filter((frame) => frame.t > low.t).reduce((most, frame) => Math.max(most, frame.flowY), 0);
  check("the colours pass a little beyond where they were and come back", past > 0 && past < 0.5 * -low.flowY, `Hard nod at Neutral: ${fixed(-low.flowY, 3)} down, then ${fixed(past, 3)} the other way, then 0`);
}

/** A random number source that repeats. */
const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

// An accent's wave: it sets off on the beat from the side the head moved from, and no spike drops at once to make room for it.
{
  const smooth = (low, high, x) => {
    const t = Math.min(Math.max((x - low) / (high - low), 0), 1);
    return t * t * (3 - 2 * t);
  };
  /** The shader's sum for how far one wave lifts a spike at `m` (`waveLift()` in ball-glsl.ts). */
  const waveLift = (m, own, wave, shape) => {
    const bend = 0.07 * Math.sin((3.1 * m[0] - 2.3 * m[1] + 1.7 * m[2]) * 2 + 1.3 * wave.front) + 0.04 * Math.sin((-2.2 * m[0] + 4.1 * m[1] + 3.3 * m[2]) * 2.6);
    const behind = wave.front - (m[0] * wave.x + m[1] * wave.y + m[2] * wave.z) + shape.rag * (bend + (own - 0.5) * 2.4 * shape.gap);
    const len = shape.length * (0.7 + 0.4 * ((own * 7.31) % 1));
    return smooth(0, 1.5 * shape.gap + 0.02, behind) * (1 - smooth(0.5 * len, len, behind)) * (0.75 + 0.25 * Math.exp(-behind / (0.3 * len + 0.02)));
  };
  const spots = [];
  const random = seeded(5);
  for (let i = 0; i < 300; i++) {
    const v = [random() - 0.5, random() - 0.5, random() - 0.5];
    const size = Math.hypot(...v);
    spots.push(v.map((value) => value / size));
  }
  /** The most a wave lifts any spike anywhere on the ball. The figure's spikes are read off the same ball. */
  const lifts = (wave, shape) => {
    let most = 0;
    for (const spot of [...spots, [wave.x, wave.y, wave.z], [-wave.x, -wave.y, -wave.z]]) for (const own of [0, 0.25, 0.5, 0.75, 0.999]) most = Math.max(most, waveLift(spot, own, wave, shape));
    return most;
  };
  const controls = { flow: 0.2, waveLength: 0.6, spikeSize: 1.3 };
  const totals = { fired: 0, reached: 0, sent: 0, dropped: 0, early: 0, worstDrop: 0, worstLate: 0, hurried: 0, fastest: 0, ownWaves: 0 };
  for (const name of FEELINGS) {
    const feel = layered(feelingFor(name), "speaking", copyFeeling(feelingFor(name)));
    const shape = waveShape(feel, controls.waveLength, controls.spikeSize);
    const run = { accents: newAccents(), melt: newMelt(), flowed: { x: 0, y: 0, swirl: 0 }, clock: 0 };
    const pick = seeded(name.length);
    const kinds = ACCENT_NAMES.filter((kind) => ACCENTS[kind].stroke);
    let next = 1;
    let beat = null;
    let stroke = null;
    for (let t = 0; t < 400; t += 1 / 60) {
      if (t >= next) {
        const kind = kinds[Math.floor(pick() * kinds.length)];
        fireAccent(run.accents, kind, PAD_POINTS[name], null, 1);
        totals.fired++;
        beat = t + accentLead(kind, PAD_POINTS[name]);
        stroke = t + strokeAt(kind, PAD_POINTS[name]);
        // Stresses in speech: from a third of a second to two seconds apart.
        next = t + 0.33 + 1.7 * pick() * pick();
        // One fired before the last reached its beat takes that one's wave over.
        if (next > beat) totals.reached++;
      }
      const before = [...run.melt.waves];
      const fronts = before.map((wave) => wave.front);
      const marked = before.map((wave) => wave.fast !== undefined);
      speakingStep(run, feel, controls, 1 / 60);
      const after = run.melt.waves;
      for (const wave of before) {
        if (after.includes(wave)) continue;
        // A wave that has gone: what it lifted on the step before it went.
        totals.dropped++;
        totals.worstDrop = Math.max(totals.worstDrop, lifts(wave, shape));
      }
      for (const wave of after) {
        if (before.includes(wave)) continue;
        if (wave.fast === undefined) totals.ownWaves++;
        else {
          totals.sent++;
          totals.worstLate = Math.max(totals.worstLate, t + 1 / 60 - beat);
          if (t + 1 / 60 < beat - 1e-9) totals.early++;
        }
      }
      before.forEach((wave, index) => {
        if (!after.includes(wave) || marked[index] || wave.fast === undefined) return;
        // A wave that was hurried on this step, and how fast it went.
        totals.hurried++;
        if (t + 1 / 60 < stroke - 1e-9) totals.early++;
        totals.fastest = Math.max(totals.fastest, (wave.front - fronts[index]) * 60);
      });
    }
  }
  check("a wave set off or dropped lifts no spike at that moment, in 400 s of speech at each of five feelings", totals.worstDrop === 0, `${totals.dropped} waves dropped, the most any lifted was ${fixed(totals.worstDrop, 4)}`);
  check("an accent's wave sets off on its beat or up to 0.12 s after, and never before", totals.early === 0 && totals.worstLate <= 1 / 60 + 0.12 && totals.fastest <= 8 + 4 * 2 + 1e-6, `${totals.fired} accents fired, ${totals.reached} reached their beat before the next and ${totals.sent} of those sent a wave, at most ${ms(totals.worstLate)} ms after the beat. The rest had no room. ${totals.hurried} waves were hurried off first, at up to ${fixed(totals.fastest, 1)} radii a second with their own pace, none before the head's stroke began. ${totals.ownWaves} of the feeling's own waves set off between them`);
  const way = (kind, turns = 1) => {
    const run = { accents: newAccents(), melt: newMelt(), flowed: { x: 0, y: 0, swirl: 0 }, clock: 0 };
    const feel = layered(feelingFor("neutral"), "speaking", copyFeeling(feelingFor("neutral")));
    let sent = null;
    for (let fired = 0; fired < turns; fired++) {
      fireAccent(run.accents, kind, PAD_POINTS.neutral, null, 1);
      for (let t = 0; t < 3; t += 1 / 120) {
        speakingStep(run, feel, controls, 1 / 120);
        const wave = run.melt.waves.find((each) => each.fast !== undefined && each.front < -0.9);
        if (wave) sent = wave;
      }
    }
    return sent;
  };
  const down = way("hard-nod");
  const up = way("up-nod");
  const softDown = way("soft-nod");
  const softUp = way("soft-nod", 2);
  const across = way("reverse");
  const back = way("reverse", 2);
  check("a nod down sends its wave from the crown down, a nod up from the base up, a lean from the side it left", down.y < -0.9 && up.y > 0.9 && softDown.y < -0.9 && softUp.y > 0.9 && Math.abs(across.x) > 0.9 && Math.sign(back.x) === -Math.sign(across.x), `Hard nod y ${fixed(down.y, 2)}, Up nod y ${fixed(up.y, 2)}, Soft nod y ${fixed(softDown.y, 2)} then ${fixed(softUp.y, 2)}, Reverse x ${fixed(across.x, 2)} then ${fixed(back.x, 2)}`);
  check("Hold sends no wave", way("hold") === null);
}

// The eyes' part in a stroke: wider on the way up, narrower on the way down, set off 60 ms before the stroke and at their most after the head's low point.
{
  const base = copyFeeling(feelingFor("neutral"));
  const out = copyFeeling(base);
  const rows = [];
  for (const name of ["neutral", "angry", "deflated"]) {
    for (const kind of ACCENT_NAMES) {
      const { frames } = run(kind, PAD_POINTS[name]);
      const first = frames.find((frame) => frame.squint !== 0);
      if (!first) {
        rows.push({ name, kind, none: true });
        continue;
      }
      const most = frames.reduce((top, frame) => (Math.abs(frame.squint) > Math.abs(top.squint) ? frame : top));
      const low = phases(kind, PAD_POINTS[name]);
      rows.push({ name, kind, ahead: strokeAt(kind, PAD_POINTS[name]) - (first.t - STEP), after: most.t - low.low, most: most.squint });
    }
  }
  const moved = rows.filter((row) => !row.none);
  check("Reverse, Hold, Take and the gestures leave the eyes' shape to their own moves", ["reverse", "hold", "take", "shake", "tilt", "look-away", "glance", "lean-in", "bounce", "wiggle", "sigh", "peek"].every((kind) => rows.filter((row) => row.kind === kind).every((row) => row.none)) && moved.length === 24);
  check("the eyes set off 60 ms before the head's stroke at Neutral, Angry and Deflated", moved.every((row) => Math.abs(row.ahead - 0.06) <= STEP), [...new Set(moved.map((row) => ms(row.ahead)))].join(", "));
  check("the eyes are at their most after the head's low point", moved.every((row) => row.after > 0), `${ms(Math.min(...moved.map((row) => row.after)))} to ${ms(Math.max(...moved.map((row) => row.after)))} ms after`);
  const neutral = Object.fromEntries(moved.filter((row) => row.name === "neutral").map((row) => [row.kind, row.most]));
  check("a stroke down narrows the eyes and a stroke up widens them", neutral["hard-nod"] < 0 && neutral["soft-nod"] < 0 && neutral["small-beat"] < 0 && neutral["eye-lead"] < 0 && neutral["up-nod"] > 0 && neutral["body-lift"] > 0 && neutral.gap > 0, Object.entries(neutral).map(([kind, most]) => `${kind} ${fixed(most, 2)}`).join(", "));
  const tall = (kind, feel, grand, random = null) => {
    const state = newAccents();
    fireAccent(state, kind, feel, random, grand);
    let low = 1;
    let high = 1;
    for (let t = 0; t < 3; t += STEP) {
      accenting(state, STEP);
      accented(base, state, out);
      low = Math.min(low, out.eyeTall / base.eyeTall);
      high = Math.max(high, out.eyeTall / base.eyeTall);
    }
    return { low, high };
  };
  console.log(`     the eyes' height at Neutral, size 1: Hard nod ${fixed(tall("hard-nod", PAD_POINTS.neutral, 1).low)} times, Up nod ${fixed(tall("up-nod", PAD_POINTS.neutral, 1).high)} times, Small beat ${fixed(tall("small-beat", PAD_POINTS.neutral, 1).low)} times`);
  const big = [tall("hard-nod", PAD_POINTS.angry, 5, () => 1), tall("up-nod", PAD_POINTS.angry, 5, () => 1)];
  check("at size 5 on Angry the eyes' height stays between 0.82 and 1.18 times", big[0].low > 0.82 && big[1].high < 1.18, `${fixed(big[0].low)} and ${fixed(big[1].high)} times`);
  // The blink that follows the larger kinds.
  const random = seeded(9);
  const share = (kind) => {
    let blinks = 0;
    let soonest = Infinity;
    for (let i = 0; i < 2000; i++) {
      const state = newAccents();
      fireAccent(state, kind, PAD_POINTS.neutral, random, 1);
      for (let t = STEP; t < 2; t += STEP) {
        accenting(state, STEP);
        if (accentBlink(state)) {
          blinks++;
          soonest = Math.min(soonest, t - accentLead(kind, PAD_POINTS.neutral));
        }
      }
    }
    return { share: blinks / 2000, soonest };
  };
  const blinks = Object.fromEntries(ACCENT_NAMES.map((kind) => [kind, share(kind)]));
  const still = newAccents();
  fireAccent(still, "take", PAD_POINTS.neutral, null, 1);
  check("a blink follows Hard nod, Reverse and Take some of the time, after the beat, and no other kind", ACCENT_NAMES.every((kind) => (ACCENTS[kind].blink ? Math.abs(blinks[kind].share - ACCENTS[kind].blink) < 0.05 && blinks[kind].soonest > 0.15 : blinks[kind].share === 0)) && still.blink === null, ["hard-nod", "reverse", "take"].map((kind) => `${kind} ${fixed(blinks[kind].share, 2)}, ${ms(blinks[kind].soonest)} ms after the beat at the soonest`).join(". "));
}

// Accent size: nothing fires at 0, and at 5 the eyes stay under their caps.
{
  const state = newAccents();
  const before = JSON.stringify(state);
  const fired = ACCENT_NAMES.map((kind) => fireAccent(state, kind, PAD_POINTS.angry, Math.random, 0));
  check("at size 0 nothing fires and nothing changes", fired.every((answer) => answer === false) && JSON.stringify(state) === before);
  const base = copyFeeling(feelingFor("angry"));
  const out = copyFeeling(base);
  let most = { size: 1, gaze: 0, nod: 0, raw: 0 };
  for (const kind of ACCENT_NAMES) {
    const state = newAccents();
    // The largest a firing can be: Angry, size 5, and the top of its own variation.
    fireAccent(state, kind, PAD_POINTS.angry, () => 1, 5);
    for (let t = 0; t < 3; t += STEP) {
      accenting(state, STEP);
      accented(base, state, out);
      most = { size: Math.max(most.size, out.eyeSize / base.eyeSize), gaze: Math.max(most.gaze, Math.abs(out.gazeX - base.gazeX), Math.abs(out.gazeY - base.gazeY)), nod: Math.max(most.nod, Math.abs(out.nod - base.nod)), raw: Math.max(most.raw, state.springs.wide.value, Math.abs(state.springs.gazeY.value)) };
    }
  }
  check("at size 5 on Angry the eyes grow to at most 1.32 times and slide at most 2 times their reach", most.size <= 1.321 && most.gaze <= 2, `${fixed(most.size)} times, ${fixed(most.gaze)} of their reach, from as much as ${fixed(most.raw, 2)} before the cap. The largest nod is ${fixed(most.nod, 2)} radians`);
}

// Parts set off at least a frame apart, read off what a firing schedules: at twice the speed, and with some of its start skipped.
{
  const PART = { nod: "head", lift: "head", roll: "head", gazeX: "eyes", gazeY: "eyes", wide: "eyes", squint: "eyes", sag: "body", lean: "body", sway: "body" };
  const close = [];
  let least = Infinity;
  for (const kind of ACCENT_NAMES) {
    for (const name of ["neutral", "angry", "deflated"]) {
      const feel = PAD_POINTS[name];
      for (const skip of [0, 0.049, accentPrepare(kind, feel), 0.3]) {
        const state = newAccents();
        fireAccent(state, kind, feel, null, 1, skip);
        // When each part first moves: its earliest moment that sends a number away from rest.
        const starts = {};
        for (const [channel, spring] of Object.entries(state.springs)) {
          const part = PART[channel];
          const first = spring.due.find((due) => due.to !== 0);
          if (part && first) starts[part] = Math.min(starts[part] ?? Infinity, first.time);
        }
        const times = Object.values(starts);
        for (let i = 0; i < times.length; i++) {
          for (let j = i + 1; j < times.length; j++) {
            least = Math.min(least, Math.abs(times[i] - times[j]));
            if (Math.abs(times[i] - times[j]) < 1 / ACCENT.fps - 1e-9) close.push(`${kind} at ${name}, skip ${ms(skip)} ms`);
          }
        }
      }
    }
  }
  check("the parts of each kind set off at least a frame apart at three feelings, with nothing skipped, 49 ms, the whole preparation and 300 ms", close.length === 0, close.length ? [...new Set(close)].join(", ") : `the closest two are ${ms(least)} ms apart`);
  // What a skip leaves in place: the beat comes that much sooner, and the head's stroke is whole when only preparation is skipped.
  const whole = ["up-nod", "hard-nod", "soft-nod", "take"].every((kind) => {
    const feel = PAD_POINTS.neutral;
    const cut = accentPrepare(kind, feel);
    const state = newAccents();
    fireAccent(state, kind, feel, null, 1, cut);
    const stroke = state.springs.nod.due.find((due) => Math.abs(due.to) === Math.max(...state.springs.nod.due.map((each) => Math.abs(each.to))));
    return Math.abs(stroke.time - ACCENTS[kind].lag.head / ACCENT.fps) < 1e-9 && Math.abs(state.ripple.at - (accentLead(kind, feel) - cut)) < 1e-9;
  });
  check("an accent fired without its preparation starts its stroke as the head sets off, and its beat comes that much sooner", whole);
}

// A second accent fired in flight changes no number's place or speed on that frame.
{
  let jumps = 0;
  for (const first of ACCENT_NAMES) {
    for (const second of ACCENT_NAMES) {
      const state = newAccents();
      fireAccent(state, first, PAD_POINTS.angry, null, 5);
      accenting(state, 0.2);
      // Every number's place and speed, the trail and the swell with them, and the layers they give.
      const read = () => JSON.stringify([Object.values(state.springs).map((spring) => [spring.value, spring.speed]), state.trail, state.swell, accentLayers(state, newLayers())]);
      const before = read();
      fireAccent(state, second, PAD_POINTS.deflated, null, 5);
      if (read() !== before) jumps++;
    }
  }
  check("a second accent fired 0.2 s into the first moves no number and no layer on that frame, all 100 pairs", jumps === 0, jumps);
}

// The voice: at Speech motion 0 it changes nothing, it moves the head, the spikes and the colours while it sounds, and it ends exactly at rest.
{
  const base = copyFeeling(feelingFor("neutral"));
  const out = copyFeeling(base);
  const same = (a, b) => Object.keys(a).every((key) => (Array.isArray(a[key]) ? a[key].every((value, index) => value === b[key][index]) : a[key] === b[key]));
  /** Runs a voice with no words for `on` seconds and silence for `off`, at 60 frames a second. Reports what moved, and the tip of each phrase. */
  const speak = (amount, on, off) => {
    const state = newAccents();
    const most = { nod: 0, fur: 1, push: 0, changed: false };
    const tips = [];
    let tip = 0;
    for (let i = 0; i < Math.round((on + off) * 60); i++) {
      voicing(state, i < on * 60 ? null : 0, amount);
      accenting(state, 1 / 60);
      const drawn = accented(base, state, out);
      if (!same(drawn, base)) most.changed = true;
      most.nod = Math.max(most.nod, Math.abs(drawn.nod - base.nod));
      most.fur = Math.max(most.fur, accentLayers(state, newLayers()).fur);
      if (Math.abs(drawn.roll - base.roll) > Math.abs(tip)) tip = drawn.roll - base.roll;
      // A phrase's breath: the tip so far is kept and the next phrase starts a new one.
      if (i < on * 60 && babble(state.voice.clock) === 0 && Math.abs(tip) > 0 && babble(state.voice.clock + 1 / 60) > 0) {
        tips.push(tip);
        tip = 0;
      }
    }
    const springs = [state.voice.quick, state.voice.head, state.voice.phrase, state.voice.tilt];
    return { state, most, tips, rested: springs.every((spring) => spring.value === 0 && spring.speed === 0) && state.trail.x === 0 && state.trail.y === 0 && state.swell.value === 0 && same(accented(base, state, out), base) };
  };
  const off = speak(0, 6, 0);
  check("voice at Speech motion 0: the drawn feeling is the eased feeling and the spikes keep their height", !off.most.changed && off.most.fur === 1);
  const on = speak(1, 9, 8);
  const degrees = (radians) => fixed((radians * 180) / Math.PI, 2);
  check("voice at Speech motion 1: the head dips by under a fifth of a full nod, and the spikes stand a twentieth to a quarter taller", on.most.nod > 0 && on.most.nod < 0.2 * ACCENT_FULL.nod && on.most.fur > 1.05 && on.most.fur < 1.25, `head ${degrees(on.most.nod)} degrees, spikes ${fixed(on.most.fur, 3)} times`);
  check("voice: each phrase tips the head the other way from the last", on.tips.length >= 2 && on.tips.every((tip, index) => index === 0 || Math.sign(tip) === -Math.sign(on.tips[index - 1])), on.tips.map(degrees).join(", "));
  check("voice: 8 s after it stops every number is exactly at rest", on.rested);
  // A change of feeling in mid-phrase changes the voice's size. The springs ease it in.
  {
    const state = newAccents();
    const drawn = () => {
      const now = accented(base, state, out);
      return [now.roll / 0.02, now.lift / 0.004, now.lean / 0.006, now.nod / 0.012, accentLayers(state, newLayers()).fur];
    };
    let before = drawn();
    let usual = 0;
    let jump = 0;
    for (let i = 0; i < 150; i++) {
      voicing(state, null, i < 120 ? 1.8 : 1);
      accenting(state, 1 / 60);
      const now = drawn();
      const moved = Math.max(...now.map((value, index) => Math.abs(value - before[index])));
      if (i === 120) jump = moved;
      else if (i > 60 && i < 120) usual = Math.max(usual, moved);
      before = now;
    }
    check("voice: a change of size in mid-phrase moves nothing further on that frame than the voice moves it on any other", jump <= usual, `${fixed(jump, 4)} against ${fixed(usual, 4)} at most before`);
  }
  const grand = speak(4, 9, 8);
  check("voice at Speech motion 4: it ends exactly at rest", grand.rested, `head ${degrees(grand.most.nod)} degrees at most`);
}

// What a call may set: the side, the size and the speed of one firing.
{
  const turnOf = (options, state = newAccents()) => {
    fireAccent(state, "glance", PAD_POINTS.neutral, null, 1, 0, options);
    let most = 0;
    let when = 0;
    for (let t = STEP; t <= 3; t += STEP) {
      accenting(state, STEP);
      if (Math.abs(state.springs.turn.value) > Math.abs(most)) {
        most = state.springs.turn.value;
        when = t;
      }
    }
    return { most, when, state };
  };
  const first = turnOf({});
  const second = turnOf({}, first.state);
  check("sideways: a Glance turns the head, and the next one turns it the other way", Math.abs(first.most) > 0.5 * ACCENT_FULL.turn && Math.sign(second.most) === -Math.sign(first.most), `${fixed(first.most, 3)} then ${fixed(second.most, 3)} of a full turn`);
  check("options: side sends it to the side asked for, twice running", turnOf({ side: -1 }).most < 0 && turnOf({ side: -1 }, turnOf({ side: -1 }).state).most < 0 && turnOf({ side: 1 }).most > 0);
  check("options: size 2 turns it twice as far, and size 0 fires nothing", Math.abs(turnOf({ size: 2, side: 1 }).most / turnOf({ side: 1 }).most - 2) < 1e-6 && fireAccent(newAccents(), "glance", PAD_POINTS.neutral, null, 1, 0, { size: 0 }) === false);
  /** Seconds after the head sets off at which a Glance's turn is half of full size. */
  const reach = (options) => {
    const state = newAccents();
    fireAccent(state, "glance", PAD_POINTS.neutral, null, 1, 0, options);
    for (let t = STEP; t <= 3; t += STEP) {
      accenting(state, STEP);
      if (state.springs.turn.value >= 0.5 * ACCENT_FULL.turn) return t - ACCENTS.glance.lag.head / ACCENT.fps;
    }
    return NaN;
  };
  const quick = reach({ speed: 2, side: 1 }) / reach({ side: 1 });
  check("options: speed 2 turns the head half of the way in half the time", Math.abs(quick - 0.5) < 0.06, fixed(quick, 3));
  const sideways = ACCENT_NAMES.filter((kind) => ["roll", "turn", "gazeX", "sway"].some((channel) => ACCENTS[kind].moves[channel]));
  check("sideways: eleven of the twenty kinds move the figure to the side", sideways.length === 11, sideways.join(", "));
}

// A lead: an accent asked for ahead of its word plays its wind-up first, and its head's stroke starts as the word does.
{
  const neutral = PAD_POINTS.neutral;
  const whole = accentWindUp("hard-nod", neutral);
  /** Asks for a Hard nod `lead` seconds ahead. Returns when the head first goes down past rest, whether it lifted first, and whether it waited. */
  const asked = (lead) => {
    const state = newAccents();
    const waiting = [];
    askAccent(state, waiting, "hard-nod", neutral, lead, {}, null);
    const waited = waiting.length === 1;
    let lifted = false;
    let stroke = NaN;
    let before = 0;
    for (let t = STEP; t <= 2; t += STEP) {
      dueAccents(state, waiting, neutral, STEP, null);
      accenting(state, STEP);
      const nod = state.springs.nod.value;
      if (nod < -1e-6) lifted = true;
      // The stroke: the head turning down from where the wind-up left it.
      if (Number.isNaN(stroke) && nod > before + 1e-9 && nod > -0.9 * 0.15 * ACCENT_FULL.nod && (lifted || nod > 0)) stroke = t - STEP;
      before = nod;
    }
    return { stroke, lifted, waited, left: waiting.length };
  };
  const head = ACCENTS["hard-nod"].lag.head / ACCENT.fps;
  const none = asked(undefined);
  const long = asked(0.6);
  const exact = asked(whole);
  const short = asked(0.15);
  const tiny = asked(0.02);
  check("lead: with none the head goes straight down with no wind-up, once its own wait is over", !none.lifted && !none.waited && Math.abs(none.stroke - head) < 0.02, `stroke at ${ms(none.stroke)} ms`);
  check("lead: with 0.6 s the accent waits, lifts first, and the stroke starts 0.6 s after the call", long.waited && long.lifted && long.left === 0 && Math.abs(long.stroke - 0.6) < 0.03, `stroke at ${ms(long.stroke)} ms, the whole wind-up is ${ms(whole)} ms`);
  check("lead: with exactly the wind-up's length it fires at once with all of it", exact.lifted && Math.abs(exact.stroke - whole) < 0.03, `stroke at ${ms(exact.stroke)} ms`);
  check("lead: with 0.15 s, less than the wind-up, part of the wind-up is left out and the stroke still starts 0.15 s on", !short.waited && Math.abs(short.stroke - 0.15) < 0.03, `stroke at ${ms(short.stroke)} ms, lifted ${short.lifted}`);
  check("lead: with less than the head's own wait it is as with none", !tiny.lifted && Math.abs(tiny.stroke - none.stroke) < 0.005);
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
