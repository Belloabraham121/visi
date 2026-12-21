// Runs the incantly's calls and the render loop in Node, with a stand-in for WebGL that records what the shader is told.
// Checks accent(), voice(), feel()'s `over`, the tool's gesture, the resting mood left out, and what each does on the canvas.
// Usage: node scripts/calls-test.mjs
const dir = new URL("../src/core/", import.meta.url);
const { createIncantly, madeOf } = await import(new URL("state.ts", dir));
const { mount } = await import(new URL("render.ts", dir));
const { expressTool } = await import(new URL("express.ts", dir));
const { POSE_NAMES } = await import(new URL("hands.ts", dir));
const { DANCE_NAMES, ROUTINE_NAMES, ROUTINES } = await import(new URL("dances.ts", dir));
const { ACCENT_NAMES, ACCENTS, ACCENT } = await import(new URL("accents.ts", dir));
const { PAD_POINTS } = await import(new URL("pad.ts", dir));
const { FEELING_NAMES, EASED } = await import(new URL("feelings.ts", dir));
const { HEAD_NAMES } = await import(new URL("parts/heads.ts", dir));
const { FIGURES, PAIRS } = await import(new URL("parts/figure.ts", dir));

let failed = 0;
const check = (what, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail === "" ? "" : `: ${detail}`}`);
};
const thrown = (run) => {
  try {
    run();
    return null;
  } catch (error) {
    return error.message;
  }
};
const fixed = (value, places = 3) => Number(value.toFixed(places));

// What the render loop needs of a page. The loop asks for its next frame, and the test keeps that call and makes it on a clock of its own.
globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
globalThis.document = { documentElement: { addEventListener() {}, removeEventListener() {} } };
let nextFrame = null;
globalThis.requestAnimationFrame = (callback) => {
  nextFrame = callback;
  return 1;
};
globalThis.cancelAnimationFrame = () => {
  nextFrame = null;
};
/** A source of chances that repeats. */
const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

/** A canvas whose WebGL takes every call and keeps the last value of every uniform, and how many frames were drawn. */
function fakeCanvas() {
  const uniforms = {};
  const seen = { uniforms, draws: 0 };
  const set = (name, ...values) => {
    uniforms[name] = values.flat().map(Number);
  };
  const gl = new Proxy(
    {
      getShaderParameter: () => true,
      getProgramParameter: () => true,
      createShader: () => ({}),
      createProgram: () => ({}),
      createBuffer: () => ({}),
      createTexture: () => ({}),
      getAttribLocation: () => 0,
      getUniformLocation: (_program, name) => name,
      uniform1f: set,
      uniform2f: set,
      uniform3f: set,
      uniform4f: set,
      uniform1i: set,
      uniform2fv: (name, values) => set(name, [...values]),
      uniform3fv: (name, values) => set(name, [...values]),
      uniform4fv: (name, values) => set(name, [...values]),
      drawArrays: () => {
        seen.draws++;
      },
    },
    { get: (target, key) => target[key] ?? (typeof key === "string" && /^[A-Z_0-9]+$/.test(key) ? 0 : () => {}) },
  );
  return { canvas: { getContext: () => gl, clientWidth: 800, clientHeight: 880, width: 0, height: 0, getBoundingClientRect: () => ({ left: 0, top: 0 }) }, seen };
}

// The resting mood left out, and the sixteen feelings.
{
  const incantly = createIncantly({ figure: "visitor" });
  check("createIncantly with no restingMood rests in neutral", JSON.stringify(incantly.state.restingMood) === JSON.stringify(PAD_POINTS.neutral));
  check("sixteen feelings, each with a point", FEELING_NAMES.length === 16 && FEELING_NAMES.every((name) => PAD_POINTS[name]), FEELING_NAMES.join(", "));
  const { sharesAt } = await import(new URL("pad.ts", dir));
  const quiet = sharesAt({ pleasure: 0.6, arousal: -0.6, dominance: 0.2 });
  const corner = sharesAt({ pleasure: 1, arousal: -1, dominance: 1 });
  check("numbers that are pleasant and quiet land on calm, and so does calm's old corner", quiet.calm > 0.6 && corner.calm > 0.8 && sharesAt(PAD_POINTS.warm).warm === 1, `${Math.round(quiet.calm * 100)}% and ${Math.round(corner.calm * 100)}%`);
  check("thirteen heads without Tall, twelve named figures, and every pair may be shown", HEAD_NAMES.length === 13 && !HEAD_NAMES.includes("tall") && Object.keys(FIGURES).length === 12 && PAIRS.length === 156, `${HEAD_NAMES.join(", ")} | ${Object.keys(FIGURES).join(", ")}`);
  check("the old name of a head is refused", thrown(() => createIncantly({ head: "tall", body: "slight" }))?.includes('no head named "tall"') ?? false);
}

// accent(): what is asked for, and when nothing is.
{
  const incantly = createIncantly({ figure: "visitor" });
  const live = madeOf(incantly).live;
  const asks = [];
  live.asked.add((ask) => asks.push(ask));
  let calls = 0;
  incantly.subscribe(() => calls++);
  incantly.accent("hard-nod");
  incantly.accent();
  check("accent() while idle does nothing and throws no error", asks.length === 0 && calls === 0 && incantly.state.activity === "idle");
  for (const activity of ["think", "work"]) {
    incantly[activity]();
    incantly.accent("shake");
  }
  check("accent() while thinking or working does nothing", asks.length === 0);
  check("an unknown kind throws in any activity", (thrown(() => incantly.accent("wink")) ?? "").includes('no accent named "wink"'), thrown(() => incantly.accent("wink")));
  incantly.listen();
  calls = 0;
  incantly.accent();
  for (const name of ACCENT_NAMES) incantly.accent(name);
  check("listening accepts exactly four named gestures and ignores accent() without a name", asks.map((ask) => ask.which).sort().join(",") === "glance,shake,soft-nod,tilt");
  check("listening gestures leave the activity and voice alone", incantly.state.activity === "listening" && live.voice === null && calls === 0);
  check("listening validates settings before dropping a word beat", thrown(() => incantly.accent("hard-nod", { speed: 0 }))?.includes("speed is 0"));
  asks.length = 0;
  incantly.speak();
  calls = 0;
  incantly.accent("hard-nod");
  incantly.accent();
  incantly.accent("glance", { side: "left", size: 2, speed: 0.5 });
  incantly.accent("glance", { side: "right", size: 50 });
  check("accent() while speaking asks for the kind, or for any", asks.length === 4 && asks[0].which === "hard-nod" && asks[1].which === "any" && Object.keys(asks[0].options).length === 0);
  check("side is left or right from the viewer, and size and speed are passed on", asks[2].options.side === -1 && asks[3].options.side === 1 && asks[2].options.size === 2 && asks[2].options.speed === 0.5, JSON.stringify(asks[2].options));
  check("a size above 3 is 3", asks[3].options.size === 3);
  incantly.accent("hard-nod", { lead: 0.3 });
  incantly.accent("hard-nod", { lead: 9 });
  check("lead is passed on in seconds, 2 at most, and is left off an accent that gives none", asks[4].lead === 0.3 && asks[5].lead === 2 && asks[0].lead === undefined, `${asks[4].lead}, ${asks[5].lead}`);
  let threw = "";
  try {
    incantly.accent("hard-nod", { lead: -1 });
  } catch (error) {
    threw = String(error.message);
  }
  check("a lead below 0 throws and names the setting", threw.includes("lead is -1"), threw);
  check("accent() changes no state and calls no listener", calls === 0);
  const bad = [
    ["a kind with capitals", () => incantly.accent("Hard nod"), "no accent named"],
    ["settings that are not an object", () => incantly.accent("tilt", 2), "the settings must be an object"],
    ["an unknown setting", () => incantly.accent("tilt", { strength: 2 }), 'no setting named "strength"'],
    ["a size below 0", () => incantly.accent("tilt", { size: -1 }), "size is -1"],
    ["a speed of 0", () => incantly.accent("tilt", { speed: 0 }), "speed is 0"],
    ["a side that is a number", () => incantly.accent("tilt", { side: 1 }), "side is 1"],
  ];
  for (const [name, run, expected] of bad) check(`accent() throws for ${name}`, (thrown(run) ?? "").includes(expected), thrown(run) ?? "nothing was thrown");
  check("a refused call asks for nothing", asks.length === 6);
  asks.length = 0;
  for (const name of ACCENT_NAMES) incantly.accent(name);
  check("speaking still accepts every accent", asks.map((ask) => ask.which).join(",") === ACCENT_NAMES.join(","));
  check("twenty kinds, in lowercase with hyphens", ACCENT_NAMES.length === 20 && ACCENT_NAMES.every((name) => /^[a-z]+(-[a-z]+)*$/.test(name) && ACCENTS[name]), ACCENT_NAMES.join(", "));
}

// voice(): beside the state.
{
  const incantly = createIncantly({ figure: "visitor" });
  const live = madeOf(incantly).live;
  let calls = 0;
  incantly.subscribe(() => calls++);
  const before = incantly.state;
  incantly.voice(0.4);
  const set = live.voice;
  incantly.voice(2);
  const high = live.voice;
  incantly.voice(-3);
  const low = live.voice;
  check("voice() keeps the loudness beside the state: no new state and no listener called", set === 0.4 && incantly.state === before && calls === 0);
  check("voice() keeps a level between 0 and 1", high === 1 && low === 0, `2 gives ${high}, -3 gives ${low}`);
  incantly.voice(null);
  check("voice(null) hands the voice back to the figure", live.voice === null);
  for (const [name, level] of [["a string", "loud"], ["NaN", NaN], ["nothing", undefined]]) check(`voice() throws for ${name}`, (thrown(() => incantly.voice(level)) ?? "").includes("It takes a number from 0 to 1, or null"));
  incantly.speak();
  incantly.voice(0.7);
  incantly.listen();
  check("a change of activity hands the voice back to the figure", live.voice === null);
}

// feel(): how long the change takes.
{
  const incantly = createIncantly({ figure: "visitor" });
  const live = madeOf(incantly).live;
  check("a change of feeling takes 0.7 seconds unless the call says", live.over === 0.7 && EASED.over === 0.7);
  incantly.feel("angry", { over: 1.2 });
  const asked = live.over;
  incantly.feel("calm", { over: 9 });
  const long = live.over;
  incantly.feel("calm", { over: 0.01 });
  const short = live.over;
  incantly.feel("warm");
  check("feel() with over sets the seconds, kept between 0.2 and 2, and the next call without it is 0.7 again", asked === 1.2 && long === 2 && short === 0.2 && live.over === 0.7, `1.2 gives ${asked}, 9 gives ${long}, 0.01 gives ${short}`);
  incantly.feel("angry", { over: 1.5 });
  incantly.think();
  incantly.setSpikiness(0.6);
  incantly.setRestingMood("calm");
  incantly.load({ activity: "listening" });
  check("other updates preserve the duration of the active feeling", live.over === 1.5);
  incantly.feel(null, { over: 0.3 });
  incantly.idle();
  check("returning to the resting mood keeps its own duration", live.over === 0.3);
  incantly.setRestingMood("warm");
  check("a new resting mood shown immediately uses the default duration", live.over === EASED.over);
  check("feel() throws for an over that is not a number", (thrown(() => incantly.feel("angry", { over: "slow" })) ?? "").includes('over is "slow"'));
  check("settleMotion takes a boolean", thrown(() => incantly.feel("angry", { settleMotion: 1 }))?.includes("settleMotion"));
  incantly.feel("delighted", { settleMotion: true });
  const settles = live.settleAt;
  incantly.listen();
  incantly.setRestingMood("calm");
  check("the settling clock belongs to this call and stays out of JSON", typeof settles === "number" && live.settleAt === settles && !JSON.stringify(incantly.state).includes("settle"));
  incantly.feel("delighted");
  check("the next call defaults to full motion even at the same point", live.settleAt === null);
  incantly.feel("unsure", { settleMotion: true });
  incantly.load({ feeling: "delighted" });
  check("loading a feeling resets settling", live.settleAt === null);
}

// The tool: three numbers for the feeling, and a gesture beside it.
{
  const incantly = createIncantly({ figure: "visitor" });
  const asks = [];
  madeOf(incantly).live.asked.add((ask) => asks.push(ask));
  const tool = expressTool(incantly);
  const warm = { pleasure: 0.5, arousal: 0, dominance: 0.25 };
  check("the tool's schema needs pleasure, arousal and dominance and takes no named feeling", tool.schema.required.join(",") === "pleasure,arousal,dominance" && !("feeling" in tool.schema.properties) && tool.schema.properties.gesture.enum.length === 20);
  check("the tool's description gives each of the sixteen feelings with its point", FEELING_NAMES.every((name) => tool.description.includes(`${name} (`)) && tool.description.includes("delighted (very pleased) at 1, 1, 1"));
  const idle = tool.run({ ...warm, gesture: "tilt" });
  check("the three numbers are shown as given, and the line back names the nearest feeling", incantly.state.feeling.pleasure === 0.5 && incantly.state.feeling.arousal === 0 && incantly.state.feeling.dominance === 0.25 && idle.includes("Showing pleasure 0.5, arousal 0, dominance 0.25, nearest to warm."), idle);
  check("a gesture asked for while idle leaves the feeling shown and says why none was made", asks.length === 0 && idle.includes("only while speaking or listening"), idle);
  incantly.listen();
  const choices = "While listening, choose from soft-nod, tilt, shake, glance.";
  check("the tool lists the listening gestures", tool.schema.properties.gesture.description.includes(choices));
  const skipped = tool.run({ ...warm, gesture: "hard-nod" });
  check("a word beat while listening leaves the feeling shown and names the available gestures", asks.length === 0 && skipped.includes("nearest to warm") && skipped.includes(choices), skipped);
  const unknown = tool.run({ ...warm, gesture: "wave" });
  check("a wrong gesture while listening lists only listening choices", unknown.includes("soft-nod, tilt, shake, glance") && !unknown.includes("hard-nod"), unknown);
  incantly.form("ball");
  const ball = tool.run({ ...warm, gesture: "glance" });
  check("the tool skips a gesture on the ball", asks.length === 0 && ball.includes("No gesture was made."), ball);
  incantly.form("figure");
  const nodded = tool.run({ ...warm, gesture: "Soft nod" });
  check("a listening gesture reaches the figure", asks.length === 1 && asks[0].which === "soft-nod" && nodded.includes("Made the gesture soft-nod."), nodded);
  asks.length = 0;
  incantly.speak();
  const made = tool.run({ pleasure: 0.8, arousal: 0.7, dominance: -0.6, gesture: "Look away" });
  check("a gesture while speaking is made, written in any case with spaces or hyphens", asks.length === 1 && asks[0].which === "look-away" && made.includes("nearest to curious") && made.includes("Made the gesture look-away."), made);
  const wrong = tool.run(JSON.stringify({ pleasure: -1, arousal: 1, dominance: 1, gesture: "wave" }));
  check("a wrong gesture leaves the feeling shown and names the gestures", asks.length === 1 && wrong.includes("nearest to angry") && wrong.includes('"gesture" must be one of'), wrong.slice(0, 80));
  const between = tool.run({ pleasure: 0.2, arousal: -0.4, dominance: 0.1, hold: 3 });
  check("a point between the named feelings is kept as it is and held", incantly.state.feeling.pleasure === 0.2 && incantly.state.feeling.arousal === -0.4 && incantly.state.feeling.until !== null && between.includes("for 3 seconds") && asks.length === 1, between);
  const past = tool.run({ pleasure: 4, arousal: "-2", dominance: "0.5" });
  check("a number past either end is brought back to it, and a number sent as text is read", incantly.state.feeling.pleasure === 1 && incantly.state.feeling.arousal === -1 && incantly.state.feeling.dominance === 0.5, past);
  const before = incantly.state;
  const missing = tool.run({ pleasure: 0.5, arousal: 0 });
  const named = tool.run({ feeling: "warm" });
  const junk = tool.run("warm");
  check("a call with a number missing, with a name alone or with plain text shows nothing and says what is needed", incantly.state === before && [missing, named, junk].every((line) => line.startsWith("No feeling was shown.") && line.includes('"pleasure", "arousal" and "dominance"')), missing);
}

// The tool: hand poses and dances beside the feeling.
{
  const incantly = createIncantly({ figure: "visitor" });
  const tool = expressTool(incantly);
  const warm = { pleasure: 0.5, arousal: 0, dominance: 0.25 };
  check("the tool offers every hand pose with what it means", tool.schema.properties.hands.enum.length === POSE_NAMES.length && tool.schema.properties.hands.description.includes("thumbs-up (a right answer, well done)"));
  check("the tool offers stop, every dance and every routine", tool.schema.properties.dance.enum.length === 1 + DANCE_NAMES.length + ROUTINE_NAMES.length && tool.schema.properties.dance.enum[0] === "stop" && tool.schema.properties.dance.description.includes("party (groove, then disco"));
  check("hands and dance are not required", !tool.schema.required.includes("hands") && !tool.schema.required.includes("dance"));
  const thumbs = tool.run({ ...warm, hands: "Thumbs up" });
  check("a hand pose is set, written in any case with spaces", incantly.state.hands === "thumbs-up" && thumbs.includes("Hands: thumbs-up."), thumbs);
  const badHands = tool.run({ ...warm, hands: "salute" });
  check("a wrong hand pose leaves the hands and the feeling and names the poses", incantly.state.hands === "thumbs-up" && badHands.includes("nearest to warm") && badHands.includes('"hands" must be one of'), badHands.slice(0, 120));
  incantly.form("ball");
  const danced = tool.run({ ...warm, dance: "Raise the roof" });
  check("a dance starts, out of the ball", incantly.state.dance === "raise-the-roof" && incantly.state.form === "figure" && danced.includes("Dancing raise-the-roof."), danced);
  const both = tool.run({ ...warm, dance: "party", hands: "wave" });
  check("a routine starts, and hands given while dancing wait for the dance to stop", incantly.state.routine === ROUTINES.party && incantly.state.dance === null && incantly.state.hands === "wave" && both.includes("Dancing the routine party.") && both.includes("when the dance stops"), both);
  const stopped = tool.run({ ...warm, dance: "stop" });
  check("stop ends the routine", incantly.state.routine === null && incantly.state.dance === null && stopped.includes("Stopped dancing."), stopped);
  const again = tool.run({ ...warm, dance: "stop" });
  check("stop when not dancing says so", again.includes("Was not dancing."), again);
  const badDance = tool.run({ ...warm, dance: "moonwalk", gesture: "tilt" });
  check("a wrong dance starts nothing, names the dances and still answers for the gesture", incantly.state.dance === null && badDance.includes('"dance" must be stop or one of') && badDance.includes("No gesture was made."), badDance.slice(0, 160));
  const noFeeling = tool.run({ dance: "groove" });
  check("a dance with no feeling numbers starts nothing", incantly.state.dance === null && noFeeling.startsWith("No feeling was shown."), noFeeling);
}

/**
 * Runs the render loop for `seconds` at 60 frames a second, with the calls in `script` made at their moments.
 * The chances the figure takes are drawn from `seed`. Returns what the shader was told on every frame.
 */
function played(script, seconds, seed = 7) {
  const chance = Math.random;
  const now = Date.now;
  let time = 0;
  Date.now = () => time;
  Math.random = seeded(seed);
  const incantly = createIncantly({ figure: "sentinel" });
  const { canvas, seen } = fakeCanvas();
  const mounted = mount(canvas, incantly);
  const frames = [];
  const due = [...script].sort((a, b) => a.at - b.at);
  let ran = 0;
  // The loop's first frame takes no time. Each one after it takes a sixtieth of a second.
  for (let i = 0; i <= Math.round(seconds * 60); i++) {
    time = (1000 * i) / 60;
    while (ran < due.length && due[ran].at <= (i - 1) / 60 + 1e-9) due[ran++].run(incantly);
    nextFrame(1000 + (1000 * i) / 60);
    if (i > 0) frames.push(JSON.stringify(seen.uniforms));
  }
  mounted.destroy();
  Date.now = now;
  Math.random = chance;
  return { frames, seen, incantly };
}

// A ref can be empty on mount. Its element may move without a React render.
{
  const { canvas, seen } = fakeCanvas();
  canvas.getBoundingClientRect = () => ({ left: 10, top: 100, width: 400, height: 440 });
  const ref = { current: null };
  let left = 520;
  const button = { isConnected: true, getBoundingClientRect: () => ({ left, top: 140, width: 40, height: 40 }) };
  const incantly = createIncantly({ figure: "visitor", followPointer: false });
  const view = mount(canvas, incantly, { target: ref });
  let index = 0;
  function draw(count = 1) {
    for (let i = 0; i < count; i++) nextFrame(1000 + 1000 * index++ / 60);
    return { ...seen.uniforms };
  }
  const front = draw();
  ref.current = button;
  const first = draw(4);
  const right = draw(80);
  check("a ref leads with the eyes, followed by the head and shoulders", front.uTurn[0] === 0
    && first.uGaze[0] > right.uGaze[0] && first.uTurn[0] > 0 && first.uTurn[0] < right.uTurn[0] * 0.5
    && first.uTurn[0] / right.uTurn[0] > first.uSway[0] / right.uSway[0]);
  left = -120;
  const leftward = draw(80);
  check("a moving element stays in view with pointer following disabled", right.uTurn[0] > 0 && leftward.uTurn[0] < 0 && leftward.uTurn[1] > 0);
  button.isConnected = false;
  const away = draw(150);
  check("a disconnected element releases the turn", Math.abs(away.uTurn[0]) < 0.001);
  button.isConnected = true;
  view.update({ target: ref, still: true });
  const still = draw();
  view.update({ target: { x: -1, y: 0 } });
  const fixed = draw();
  check("a still aims immediately and agrees with an exact turn", still.uTurn[0] === fixed.uTurn[0] && fixed.uTurn[0] < 0);
  view.update({ target: { x: 0.5, y: 1 } });
  const half = draw();
  check("exact targets go right and up with positive values", half.uTurn[0] === -fixed.uTurn[0] / 2 && half.uTurn[1] > 0);
  button.checkVisibility = () => false;
  view.update({ target: ref, still: true });
  check("a hidden target gives up control", draw().uTurn[0] === 0);
  ref.current = null;
  check("a detached ref leaves the figure facing forward", draw().uTurn[0] === 0);
  view.destroy();
}

// Switching framing updates a view in place, even at inline sizes.
{
  const { canvas, seen } = fakeCanvas();
  canvas.clientWidth = canvas.clientHeight = 32;
  const incantly = createIncantly({ figure: "visitor", restingMood: "curious" });
  const view = mount(canvas, incantly, { still: true });
  nextFrame(1000);
  const bust = { ...seen.uniforms };
  view.update({ still: true, framing: "face" });
  nextFrame(1016);
  const face = { ...seen.uniforms };
  check("the default bust and the face crop differ at 32 px", bust.uFace[0] === 0 && face.uFace[0] === 1 && face.uUnit[0] > 2 * bust.uUnit[0]);
  check("framing preserves the expression and texture", ["uLids", "uEyeForm", "uFur", "uRamp"].every(key => face[key].every((n, i) => n === bust[key][i])));
  view.update({ still: true, framing: "bust" });
  nextFrame(1032);
  check("explicit bust restores the default framing", seen.uniforms.uUnit[0] === bust.uUnit[0] && seen.uniforms.uLift[0] === bust.uLift[0]);
  view.destroy();
}

// Measure repeated movement well after the entrance. Keep the shader's feeling channels intact.
{
  for (const [name, channel, axis] of [["delighted", "uReach", 1], ["angry", "uReach", 0], ["unsure", "uGaze", 0]]) {
    const run = (options, point = name) => played([
      { at: 0, run: (incantly) => incantly.feel(point, { over: 0.45, ...options }) },
      { at: 1, run: (incantly) => incantly.listen() },
    ], 5).frames.map(frame => JSON.parse(frame));
    const full = run({});
    const quiet = run({ settleMotion: true }, PAD_POINTS[name]);
    const spread = (frames) => {
      const values = frames.slice(-60).map(frame => frame[channel][axis]);
      return Math.max(...values) - Math.min(...values);
    };
    const ratio = spread(quiet) / spread(full);
    check(`${name} starts at full strength then settles`, quiet.slice(0, 27).every((frame, i) => frame[channel][axis] === full[i][channel][axis]) && ratio > 0 && ratio < 0.12, fixed(ratio));
    check(`${name} keeps its expression, colours and spikes`, ["uEyeForm", "uLids", "uRamp", "uFur", "uSpike"].every(key =>
      quiet.every((frame, i) => frame[key].every((n, j) => n === full[i][key][j]))));
  }
}

// The loop on a canvas.
{
  const script = [
    { at: 0.2, run: (incantly) => incantly.speak() },
    { at: 0.5, run: (incantly) => incantly.accent("hard-nod") },
    { at: 0.9, run: (incantly) => incantly.accent() },
    { at: 1.2, run: (incantly) => incantly.feel("angry", { over: 0.4 }) },
    { at: 1.5, run: (incantly) => incantly.accent("reverse") },
    { at: 1.8, run: (incantly) => incantly.accent() },
    { at: 2.4, run: (incantly) => incantly.voice(0.8) },
    { at: 2.6, run: (incantly) => incantly.voice(0) },
    { at: 3, run: (incantly) => incantly.form("ball") },
    { at: 5.5, run: (incantly) => incantly.form("figure") },
    { at: 7.5, run: (incantly) => incantly.accent("take") },
    { at: 8, run: (incantly) => incantly.character({ figure: "flame" }) },
    { at: 9, run: (incantly) => incantly.idle() },
  ];
  const one = played(script, 12);
  const bad = one.frames.findIndex((frame) => /null|NaN/.test(frame));
  check("every number the shader is told is a number, on every frame of twelve seconds of calls", bad < 0 && one.frames.length === 720 && one.seen.draws === 721, bad < 0 ? `${Object.keys(one.seen.uniforms).length} uniforms a frame` : `frame ${bad}`);
  const incantly = createIncantly({ figure: "sentinel" });
  const live = madeOf(incantly).live;
  const first = mount(fakeCanvas().canvas, incantly);
  const second = mount(fakeCanvas().canvas, incantly);
  const told = live.asked.size;
  first.destroy();
  second.destroy();
  check("every canvas that shows a incantly is told of its accents, and is told no more once it is destroyed", told === 2 && live.asked.size === 0);
}

// An accent through the public call: the head's stroke starts as the call is made, with no move the other way first.
{
  /** The head's tip forward on each frame, in radians, from the moment `kind` is asked for. */
  const tips = (kind, settings) => {
    const still = played([{ at: 0, run: (incantly) => incantly.speak() }], 3.5);
    const fired = played([{ at: 0, run: (incantly) => incantly.speak() }, { at: 2, run: (incantly) => incantly.accent(kind, settings) }], 3.5);
    // The voice moves the head too, and both runs draw the same chances. What the accent adds is the difference between the two.
    return fired.frames.slice(120).map((frame, index) => -(JSON.parse(frame).uTurn[1] - JSON.parse(still.frames[120 + index]).uTurn[1]));
  };
  const nod = tips("hard-nod");
  const lagged = ACCENTS["hard-nod"].lag.head / ACCENT.fps;
  const first = nod.findIndex((value) => Math.abs(value) > 1e-4);
  const low = Math.max(...nod);
  check("a hard nod asked for on a word tips the head forward at once: no lift first", Math.min(...nod.slice(0, 12)) > -1e-4 && low > 0.03, `the head first moves ${Math.round((1000 * (first + 1)) / 60)} ms after the call and tips ${fixed((low * 180) / Math.PI, 1)} degrees`);
  check("the head's stroke starts within a frame of the head's own wait after the call", (first + 1) / 60 <= lagged + 2 / 60, `${Math.round((1000 * (first + 1)) / 60)} ms, and the head waits ${Math.round(1000 * lagged)} ms`);
  const big = Math.max(...tips("hard-nod", { size: 2 }));
  check("size 2 tips it about twice as far", big / low > 1.6 && big / low < 2.4, fixed(big / low, 2));
  const none = tips("hard-nod", { size: 0 });
  check("size 0 moves nothing", none.every((value) => Math.abs(value) < 1e-9));

  // While idle the same call moves nothing on the canvas.
  const quiet = played([{ at: 2, run: (incantly) => incantly.accent("hard-nod") }], 3.5);
  const rest = played([], 3.5);
  check("an accent asked for while idle draws the same frames as none", quiet.frames.every((frame, index) => frame === rest.frames[index]));

  const listen = { at: 0, run: (incantly) => incantly.listen() };
  const listening = played([listen], 2).frames;
  const sameFrames = (frames, other) => frames.every((frame, i) => frame === other[i]);
  const lateSpeech = (incantly) => {
    incantly.voice(1);
    incantly.accent();
    incantly.accent("hard-nod");
  };
  const ignored = played([listen, { at: 0.5, run: lateSpeech }], 2);
  check("a late voice level and speech beats do not change a listening frame", sameFrames(ignored.frames, listening));
  for (const [kind, uniform, axis] of [["soft-nod", "uTurn", 1], ["tilt", "uTurn", 2], ["shake", "uTurn", 0], ["glance", "uGaze", 0]]) {
    const gesture = { at: 0.5, run: (incantly) => incantly.accent(kind, { side: "right" }) };
    const frames = played([listen, gesture], 2).frames;
    const moved = frames.slice(30, 60).some((frame, i) => Math.abs(JSON.parse(frame)[uniform][axis] - JSON.parse(listening[30 + i])[uniform][axis]) > 0.001);
    check(`${kind} moves the listening figure`, moved);
  }

  const speak = { at: 0, run: (incantly) => incantly.speak() };
  const switchToListening = { at: 0.5, run: (incantly) => incantly.listen() };
  const queued = { at: 0.25, run: (incantly) => incantly.accent("hard-nod", { lead: 1 }) };
  const immediate = { at: 0.5, run: (incantly) => incantly.accent("glance") };
  const listenerNod = { at: 0.5, run: (incantly) => incantly.accent("soft-nod") };
  const interrupted = played([speak, queued, immediate, switchToListening, listenerNod], 2);
  const fresh = played([speak, switchToListening, listenerNod], 2);
  const noNod = played([speak, switchToListening], 2);
  check("listening drops queued and same-frame speech gestures and keeps the new nod", sameFrames(interrupted.frames, fresh.frames) && !sameFrames(fresh.frames, noNod.frames));
  const resume = { at: 0.5, run: (incantly) => incantly.speak() };
  check("a brief interruption between frames cancels pending speech gestures", sameFrames(played([speak, queued, immediate, switchToListening, resume], 2).frames, played([speak], 2).frames));
  const later = { at: 0.25, run: (incantly) => incantly.accent("glance", { lead: 1 }) };
  const delayed = played([listen, later, switchToListening], 2).frames;
  check("repeating listen() keeps a scheduled glance", sameFrames(delayed.slice(0, 60), listening) && !sameFrames(delayed, listening));
  check("speaking cancels a scheduled listening gesture", sameFrames(played([listen, later, resume], 2).frames, played([listen, resume], 2).frames));

  // The voice: a level passed in moves the spikes with it, and silence passed in keeps them down.
  const loud = played([{ at: 0, run: (incantly) => incantly.speak() }, { at: 1, run: (incantly) => incantly.voice(1) }], 2.5);
  const silent = played([{ at: 0, run: (incantly) => incantly.speak() }, { at: 1, run: (incantly) => incantly.voice(0) }], 2.5);
  const fur = (run) => JSON.parse(run.frames.at(-1)).uFur[0];
  check("a loud voice stands the fine spikes taller than a silent one", fur(loud) > 1.05 * fur(silent), `${fixed(fur(loud) / fur(silent), 3)} times`);
}

// A change of feeling on the canvas takes about the seconds asked for.
{
  const reach = (over) => {
    const run = played([{ at: 0.5, run: (incantly) => incantly.feel("delighted", over === undefined ? undefined : { over }) }], 4);
    const pace = run.frames.map((frame) => JSON.parse(frame).uSpike[2]);
    const from = pace[29];
    const to = pace.at(-1);
    return (pace.findIndex((value, index) => index > 30 && Math.abs(value - from) >= 0.95 * Math.abs(to - from)) - 30) / 60;
  };
  const plain = reach(undefined);
  const slow = reach(1.4);
  check("a wave setting is within a twentieth of its new value about 0.7 seconds after feel(), and about 1.4 with over: 1.4", Math.abs(plain - 0.7) < 0.08 && Math.abs(slow - 1.4) < 0.12, `${fixed(plain, 2)} s and ${fixed(slow, 2)} s`);
}

// Angry lowers the eyelids. Thinking rolls the head. Each change should take
// the same path as it did alone, including when the other one starts mid-turn.
{
  const feel = { at: 0, run: (incantly) => incantly.feel("angry", { over: 1.6 }) };
  const frames = (...calls) => played(calls, 2).frames.map((frame) => JSON.parse(frame));
  const angry = frames(feel);
  for (const at of [0, 0.25, 1.7]) {
    const activity = { at, run: (incantly) => incantly.think() };
    const thinking = frames(activity);
    const both = frames(feel, activity);
    check(`thinking at ${at}s keeps the 1.6s feeling change`, both.every((frame, i) => frame.uLids[0] === angry[i].uLids[0]));
    check(`thinking at ${at}s keeps the usual activity timing`, both.every((frame, i) => frame.uTurn[2] === thinking[i].uTurn[2]));
  }
  const startle = { at: 0, run: (incantly) => incantly.feel(PAD_POINTS.startled, { over: 0.3 }) };
  const listen = { at: 0, run: (incantly) => incantly.listen() };
  const first = played([startle, listen], 1);
  const last = played([listen, startle], 1);
  check("the order of feel() and listen() makes no difference to the frames", first.frames.every((frame, i) => frame === last.frames[i]));
  // Listening multiplies the feeling's spike height. Both can change on the same frame.
  const spikes = (...calls) => frames(...calls).map((frame) => frame.uFur[0]);
  const neutral = spikes()[0];
  const startled = spikes(startle);
  const listening = spikes(listen);
  check("listening scales the spikes as the feeling changes", spikes(startle, listen).every((fur, i) => Math.abs(fur - startled[i] * listening[i] / neutral) < 1e-9));
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
