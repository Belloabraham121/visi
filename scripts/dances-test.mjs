// Checks the dances and routines: every dance gives finite numbers, routines play their parts in order and loop,
// a routine blends smoothly from one dance into the next, and incantly.routine() checks what it is given.
// Usage: node scripts/dances-test.mjs
const dir = new URL("../src/core/", import.meta.url);
const { DANCES, DANCE_NAMES, DANCE_BPM, danceAt, ROUTINES, ROUTINE_NAMES, routineAt, routineDanceAt } = await import(new URL("dances.ts", dir));
const { createIncantly } = await import(new URL("state.ts", dir));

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
const numbers = (move) => [move.sway, move.reachX, move.reachY, move.roll, move.nod, move.sag, ...[move.right, move.left].flatMap((h) => [h.x, h.y, h.turn, h.size, ...h.curl, h.thumb, h.thumbAngle, h.spread, h.show, h.width])];
const beat = 60 / DANCE_BPM;
const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-6);

check("there are 33 dances", DANCE_NAMES.length === 33, String(DANCE_NAMES.length));
for (const name of DANCE_NAMES) {
  let ok = true;
  for (let t = 0; t < 16; t += 0.137) if (!numbers(danceAt(name, t)).every(Number.isFinite)) ok = false;
  check(`${name} gives finite numbers`, ok);
  check(`${name} says what it means`, typeof DANCES[name].means === "string" && DANCES[name].means.length > 0);
}

for (const name of ROUTINE_NAMES) {
  const steps = ROUTINES[name];
  check(`routine ${name} names only real dances`, steps.every((s) => DANCE_NAMES.includes(s.dance)));
  // Halfway through each part, the routine is that dance exactly.
  let start = 0;
  let inOrder = true;
  for (const s of steps) {
    const mid = (start + s.beats / 2) * beat;
    if (routineDanceAt(steps, mid) !== s.dance) inOrder = false;
    if (!same(numbers(routineAt(steps, mid)), numbers(DANCES[s.dance].at((mid * DANCE_BPM) / 60)))) inOrder = false;
    start += s.beats;
  }
  check(`routine ${name} plays its parts in order`, inOrder);
  check(`routine ${name} loops`, routineDanceAt(steps, (start + 0.5) * beat) === steps[0].dance);
  // Across each change of dance: a beat before it, still the old dance; at it, all the new one; between, part of each.
  let blends = true;
  let at = 0;
  steps.forEach((s, i) => {
    at += s.beats;
    const next = steps[(i + 1) % steps.length];
    if (next.dance === s.dance) return;
    const before = (at - 1) * beat - 1e-6;
    const end = at * beat;
    const mid = (at - 0.5) * beat;
    if (!same(numbers(routineAt(steps, before)), numbers(DANCES[s.dance].at((before * DANCE_BPM) / 60)))) blends = false;
    const a0 = numbers(DANCES[s.dance].at((mid * DANCE_BPM) / 60));
    const a1 = numbers(DANCES[next.dance].at((mid * DANCE_BPM) / 60));
    const m = numbers(routineAt(steps, mid));
    if (!m.every((v, k) => Math.abs(v - (a0[k] + a1[k]) / 2) < 1e-6)) blends = false;
    const n = numbers(routineAt(steps, end));
    const n1 = numbers(DANCES[next.dance].at((end * DANCE_BPM) / 60));
    if (!n.every((v, k) => Math.abs(v - n1[k]) < 1e-6)) blends = false;
  });
  check(`routine ${name} blends each dance into the next over a beat`, blends);
}

// Talking hands follow the feeling and the stress on a word.
{
  const { talkMood, talkingHands, TALK_MOODS } = await import(new URL("hands.ts", dir));
  const { PAD_POINTS } = await import(new URL("pad.ts", dir));
  check("an angry voice talks with cross hands", talkMood(PAD_POINTS.angry) === "cross");
  check("a delighted voice talks with happy hands", talkMood(PAD_POINTS.delighted) === "happy");
  check("a sad voice talks with low hands", talkMood(PAD_POINTS.sad) === "low");
  check("a neutral voice talks with calm hands", talkMood(PAD_POINTS.neutral) === "calm");
  check("every phrase of a cross voice takes a cross gesture", [0, 1, 2, 3, 4, 5].every((n) => TALK_MOODS.cross.includes(talkingHands(n, 0.5, 1, PAD_POINTS.angry).name)));
  const raise = TALK_MOODS.cross.indexOf("raise-hand");
  const calm = talkingHands(raise, 0.5, 1, PAD_POINTS.angry, 0).right.y;
  const stressed = talkingHands(raise, 0.5, 1, PAD_POINTS.angry, 1).right.y;
  check("a stressed word lifts a cross voice's raised hand", stressed > calm + 0.05, `${calm.toFixed(3)} -> ${stressed.toFixed(3)}`);
  const quiet = talkingHands(0, 1, 1, PAD_POINTS.sleepy, 1);
  const loud = talkingHands(0, 1, 1, PAD_POINTS.delighted, 1);
  check("a stirred-up feeling moves the hands higher than a sleepy one", loud.right.y > quiet.right.y);
}

const incantly = createIncantly({ figure: "visitor" });
incantly.routine("party");
check("routine() by name starts it and stops any dance", incantly.state.routine === ROUTINES.party && incantly.state.dance === null);
incantly.dance("robot");
check("dance() stops the routine", incantly.state.routine === null && incantly.state.dance === "robot");
incantly.routine([{ dance: "wave", beats: 4 }, { dance: "dab", beats: 4 }]);
check("routine() takes a list of dances", incantly.state.routine?.length === 2 && incantly.state.dance === null);
incantly.routine(null);
check("routine(null) stops it", incantly.state.routine === null);
check("routine() refuses an unknown name", /no routine named/.test(thrown(() => incantly.routine("nope")) ?? ""));
check("routine() refuses an unknown dance", /no dance named/.test(thrown(() => incantly.routine([{ dance: "nope", beats: 4 }])) ?? ""));
check("routine() refuses a part under 2 beats", /at least 2 beats/.test(thrown(() => incantly.routine([{ dance: "wave", beats: 1 }])) ?? ""));
check("routine() refuses an empty list", /at least one dance/.test(thrown(() => incantly.routine([])) ?? ""));

// The review's fixes.
{
  const { definePose, POSES } = await import(new URL("hands.ts", dir));
  const { defineFeeling } = await import(new URL("lab.ts", dir));
  const { expressTool } = await import(new URL("express.ts", dir));
  const v = createIncantly({ figure: "visitor" });
  v.hands("thumbs-up");
  v.handShape("cartoon");
  v.setBall({ shape: "gem" });
  v.routine("street");
  v.talkingHands(false);
  const saved = JSON.parse(JSON.stringify(v.state));
  const w = createIncantly({ figure: "visitor" });
  const loaded = thrown(() => w.load(saved));
  check("a whole saved state loads", loaded === null, loaded ?? "");
  check("loading brings back the hands, ball and routine", w.state.hands === "thumbs-up" && w.state.handShape === "cartoon" && w.state.ball.shape === "gem" && w.state.routine?.length === ROUTINES.street.length && w.state.talkingHands === false);
  check("load() refuses a wrong hand pose", /no hand pose named/.test(thrown(() => w.load({ hands: "salute" })) ?? ""));

  const x = createIncantly({ figure: "visitor" });
  x.dance("groove");
  x.form("ball");
  x.dance("groove");
  check("asking for the same dance brings a ball back to the figure", x.state.form === "figure" && x.state.dance === "groove");
  check("routine() refuses a name that is not its own", /no routine named/.test(thrown(() => x.routine("constructor")) ?? "") && x.state.dance === "groove");

  const y = createIncantly({ figure: "visitor" });
  y.work();
  y.dance("disco");
  await new Promise((resolve) => setTimeout(resolve, 1600));
  check("dancing calls off the ball booked for working", y.state.form === "figure");

  definePose("My_pose", POSES.wave);
  const tool = expressTool(createIncantly({ figure: "visitor" }));
  const said = tool.run({ pleasure: 0, arousal: 0, dominance: 0, hands: "My_pose" });
  check("the tool takes a pose by its exact name", said.includes("Hands: My_pose."), said);

  const z = createIncantly({ figure: "visitor" });
  z.hands("wave", { hold: 0.2 });
  const waving = z.state.hands;
  await new Promise((resolve) => setTimeout(resolve, 350));
  check("a held pose drops back to away by itself", waving === "wave" && z.state.hands === "away");
  z.hands("wave", { hold: 0.2 });
  z.hands("think");
  await new Promise((resolve) => setTimeout(resolve, 350));
  check("a new pose stops the old pose's drop", z.state.hands === "think");
  // A bad point leaves a held pose and its timer alone.
  const q = createIncantly({ figure: "visitor" });
  q.hands("wave", { hold: 0.2 });
  thrown(() => q.point({ x: NaN, y: 0 }));
  await new Promise((resolve) => setTimeout(resolve, 350));
  check("a bad point leaves the held pose's drop running", q.state.hands === "away");
  // Loading the hands stops an old timer; a saved one still to run starts again in a new store.
  const r = createIncantly({ figure: "visitor" });
  r.hands("wave", { hold: 0.2 });
  r.load({ hands: "wave", pointAt: null });
  await new Promise((resolve) => setTimeout(resolve, 350));
  check("loading the hands stops the old pose's drop", r.state.hands === "wave");
  const s0 = createIncantly({ figure: "visitor" });
  s0.hands("wave", { hold: 0.2 });
  const moved = createIncantly({ figure: "visitor" });
  moved.load({ hands: s0.state.hands, handsUntil: s0.state.handsUntil });
  await new Promise((resolve) => setTimeout(resolve, 350));
  check("a held pose carried to a new store still drops", moved.state.hands === "away");
  const t0 = createIncantly({ figure: "visitor" });
  t0.setBall({ shape: "gem" });
  t0.load({ ball: { shape: undefined } });
  check("an undefined ball part keeps its value", t0.state.ball.shape === "gem");
  t0.routine("party");
  t0.load({ dance: "groove" });
  check("loading a dance alone ends the routine", t0.state.dance === "groove" && t0.state.routine === null);
  const u = createIncantly({ figure: "visitor" });
  u.point({ x: 1, y: 0 });
  u.load({ hands: "wave", pointAt: null, handsUntil: Date.now() + 200 });
  await new Promise((resolve) => setTimeout(resolve, 350));
  check("a held wave loaded over a point still drops", u.state.hands === "away" && u.state.pointAt === null);
  const w0 = createIncantly({ figure: "visitor" });
  w0.work();
  w0.load({ dance: "groove" });
  await new Promise((resolve) => setTimeout(resolve, 900));
  check("loading a dance calls off the ball booked for working", w0.state.form === "figure");
  // The booked ball's time carries to another store; a called-off one stays off.
  const g1 = createIncantly({ figure: "visitor" });
  g1.work();
  const due = g1.ballDue();
  const g2 = createIncantly({ figure: "visitor" });
  g2.load({ activity: "working", form: "figure", ballDue: due });
  check("a booked ball's time carries over", typeof due === "number" && g2.ballDue() === due);
  await new Promise((resolve) => setTimeout(resolve, 800));
  check("the carried ball comes at its time", g2.state.form === "ball");
  const g3 = createIncantly({ figure: "visitor" });
  g3.work();
  g3.dance("groove");
  const g4 = createIncantly({ figure: "visitor" });
  g4.load({ activity: "working", form: "figure", dance: "groove", ballDue: g3.ballDue() });
  await new Promise((resolve) => setTimeout(resolve, 800));
  check("a ball called off by a dance stays off in another store", g3.ballDue() === null && g4.state.form === "figure");
  const quick = expressTool(createIncantly({ figure: "visitor" }));
  check("the tool says quick signs drop by themselves", quick.schema.properties.hands.description.includes("drop by themselves"));
  const { mouthGoal } = await import(new URL("mouth.ts", dir));
  const { PAD_POINTS: P } = await import(new URL("pad.ts", dir));
  check("a happy mouth smiles with cheek lines", mouthGoal(P.delighted, 0).curve > 0.8 && mouthGoal(P.delighted, 0).lines > 0.8);
  check("a sad mouth turns down", mouthGoal(P.sad, 0).curve < -0.3);
  check("a startled mouth is an o", mouthGoal(P.startled, 0).round > 0.9);
  check("a cross mouth is pressed", mouthGoal(P.angry, 0).press > 0.7);
  check("an open mouth opens on a loud word", mouthGoal(P.neutral, 1, "open").open > mouthGoal(P.neutral, 0, "open").open + 0.5);
  check("a line mouth stays shut and smiles on a word", mouthGoal(P.neutral, 1, "line").open === 0 && mouthGoal(P.neutral, 1, "line").curve > mouthGoal(P.neutral, 0, "line").curve + 0.2);
  check("at rest the mouth is a shut line, even happy", mouthGoal(P.delighted, 0).open === 0 && mouthGoal(P.neutral, 0).open === 0);
  check("talking, the mouth opens as far as the sound is loud", mouthGoal(P.neutral, 0.2).open < mouthGoal(P.neutral, 0.9).open && mouthGoal(P.neutral, 0.9).open > 0.8);
  check("a feeling cannot take another feeling's point", /already sits at that point/.test(thrown(() => defineFeeling("copy-of-neutral", {}, { pleasure: 0, arousal: 0, dominance: 0 })) ?? ""));
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
