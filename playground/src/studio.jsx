import { useState } from 'react';
import { defineHead, defineFeeling, defineGesture, FEELING_NAMES, HEAD_NAMES } from 'incantly-mascot';

// Incantly's own heads, read before any saved head is made. A head saved under one of these names would replace it and could stop a character from fitting its body.
const BUILT_IN_HEADS = new Set(HEAD_NAMES);
import { allowed } from 'incantly-core/parts/figure.ts';
import { isTalking } from 'incantly-core/activities.ts';
import { FEELINGS } from 'incantly-core/feelings.ts';

// ---------- saved creations ----------
const LAB_KEY = 'incantly-play-lab-v1';
export const readLab = () => {
  try {
    return { heads: {}, feelings: {}, gestures: {}, ...JSON.parse(localStorage.getItem(LAB_KEY) ?? '{}') };
  } catch {
    return { heads: {}, feelings: {}, gestures: {} };
  }
};
// Returns false when the browser will not save (blocked or full); the Studio keeps working until a reload.
const writeLab = (lab) => {
  try {
    localStorage.setItem(LAB_KEY, JSON.stringify(lab));
    return true;
  } catch {
    return false;
  }
};

/** Puts every saved creation back into Incantly. Run before any face is made. */
export function loadLab() {
  const lab = readLab();
  // A saved item that no longer loads is skipped, so one bad save cannot blank the page.
  const each = (list, fn) => {
    for (const [name, value] of Object.entries(list ?? {})) {
      try {
        fn(name, value);
      } catch (e) {
        console.warn(`Skipped saved ${name}:`, e);
      }
    }
  };
  each(lab.heads, (name, shape) => {
    if (BUILT_IN_HEADS.has(name)) throw new Error(`${name} is one of Incantly's own heads`);
    defineHead(name, shape);
  });
  each(lab.feelings, (name, f) => defineFeeling(name, f.tune, f.at, f.from));
  each(lab.gestures, (name, g) => defineGesture(name, g));
}

const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---------- presets ----------
const HEAD_PRESETS = {
  Round: { half: 0.14, wide: 0.14, mid: 0, low: 2, high: 2 },
  Plate: { half: 0.075, wide: 0.2, mid: 0, low: 2.2, high: 2.2 },
  Triangle: { half: 0.16, wide: 0.15, mid: -0.85, low: 4, high: 1 },
  Box: { half: 0.12, wide: 0.13, mid: 0, low: 6, high: 6 },
  Tall: { half: 0.2, wide: 0.1, mid: 0, low: 3, high: 3 },
  Egg: { half: 0.16, wide: 0.12, mid: -0.3, low: 2, high: 1.75 },
  Drop: { half: 0.17, wide: 0.12, mid: -0.4, low: 2.2, high: 1.3 },
};
const EYES = { x: 0.45, y: -0.05, w: 0.055, h: 0.06, tilt: 0 };

const FEELING_SLIDERS = [
  ['Eyes', [
    ['eyeWide', 'Eye width', 0.5, 1.6, 0.01], ['eyeTall', 'Eye height', 0.4, 1.6, 0.01], ['eyeSize', 'Eye size', 0.5, 1.8, 0.01],
    ['eyeTilt', 'Eye tilt', -30, 30, 1], ['lidTop', 'Top lid (2 = open)', 0, 2, 0.01], ['lidBottom', 'Bottom lid (2 = open)', 0, 2, 0.01],
    ['glow', 'Glow', 0, 2, 0.01], ['gazeY', 'Look up / down', -1, 1, 0.01],
  ]],
  ['Head and body', [
    ['headWide', 'Head width', 0.8, 1.25, 0.01], ['headTall', 'Head height', 0.8, 1.25, 0.01], ['shoulders', 'Shoulders', 0.8, 1.2, 0.01],
    ['lift', 'Head up / down', -0.05, 0.05, 0.001], ['sag', 'Shoulders drop', -0.06, 0.08, 0.001], ['nod', 'Head tip', -0.25, 0.25, 0.01],
    ['roll', 'Head roll', -0.3, 0.3, 0.01], ['lean', 'Lean in', -0.06, 0.08, 0.001],
  ]],
  ['Motion', [
    ['bounce', 'Bounce', 0, 1.5, 0.01], ['tremble', 'Tremble', 0, 1, 0.01], ['dart', 'Eye dart', 0, 1, 0.01], ['pop', 'Push on arrival', -1.5, 2, 0.01],
  ]],
  ['Spikes and flow', [
    ['fur', 'Spike height', 0, 2, 0.01], ['furPace', 'Spike speed', 0, 3, 0.01], ['flowY', 'Colours rise', -1, 3, 0.01], ['swirl', 'Swirl', 0, 1.5, 0.01],
  ]],
];
const FEELING_DEFAULT = { eyeWide: 1, eyeTall: 1, eyeSize: 1, eyeTilt: 0, lidTop: 2, lidBottom: 2, glow: 1, gazeY: 0, headWide: 1, headTall: 1, shoulders: 1, lift: 0, sag: 0, nod: 0, roll: 0, lean: 0, bounce: 0, tremble: 0, dart: 0, pop: 0, fur: 0.5, furPace: 0.6, flowY: 0.5, swirl: 0.2 };
const FEELING_COLOURS = { top: '#3d7bff', mid: '#99cdfc', bottom: '#3ddc97', chest: '#99cdfc', shoulder: '#3d7bff', base: '#8b5cf6' };

const hexOf = (flat, at) => '#' + [0, 1, 2].map((k) => Math.round(Math.min(1, Math.max(0, flat[at + k] ?? 0)) * 255).toString(16).padStart(2, '0')).join('');
/** A feeling's own slider numbers and colours, so the Studio starts from it. Anything it lacks takes the default. */
function seeded(name) {
  const f = FEELINGS[name];
  if (!f) return { nums: { ...FEELING_DEFAULT }, cols: { ...FEELING_COLOURS } };
  const nums = {};
  for (const key of Object.keys(FEELING_DEFAULT)) nums[key] = typeof f[key] === 'number' ? f[key] : FEELING_DEFAULT[key];
  const stops = f.ramp.length / 3;
  // The body's patches: the first of the chest, of the shoulders and of the base carry no shading.
  const cols = { top: hexOf(f.ramp, 0), mid: hexOf(f.ramp, 3 * Math.floor(stops / 2)), bottom: hexOf(f.ramp, 3 * (stops - 1)), chest: hexOf(f.body, 0), shoulder: hexOf(f.body, 12), base: hexOf(f.body, 27) };
  return { nums, cols };
}

const GESTURE_PRESETS = {
  'Squash and hop': { repeats: 2, gap: 8, snap: 5, lift: 1, squash: -0.8, nod: -0.3, roll: 0, lean: 0, lookX: 0, lookY: 0.3, alternate: false },
  'Happy wobble': { repeats: 3, gap: 6, snap: 5, lift: 0.3, squash: 0, nod: 0, roll: 0.8, lean: 0, lookX: 0, lookY: 0.2, alternate: true },
  'Slow yes': { repeats: 2, gap: 10, snap: 3, lift: -0.4, squash: 0.2, nod: 0.7, roll: 0, lean: 0.2, lookX: 0, lookY: -0.2, alternate: false },
  'Excited shiver': { repeats: 5, gap: 3, snap: 7, lift: 0.4, squash: -0.3, nod: 0, roll: 0.3, lean: 0.3, lookX: 0, lookY: 0.2, alternate: true },
};
const GESTURE_SLIDERS = [
  ['repeats', 'Times', 1, 6, 1], ['gap', 'Frames apart', 2, 16, 1], ['snap', 'Snap', 1, 8, 0.1],
  ['lift', 'Up / down', -1, 1, 0.01], ['squash', 'Squash (shoulders)', -1, 1, 0.01], ['nod', 'Nod', -1, 1, 0.01],
  ['roll', 'Rock side to side', -1, 1, 0.01], ['lean', 'Lean in', -1, 1, 0.01], ['lookX', 'Look left / right', -1, 1, 0.01], ['lookY', 'Look up / down', -1, 1, 0.01],
];

function Slider({ label, value, min, max, step, onChange }) {
  return (
    <label className="sl">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <b>{Number(value).toFixed(step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3)}</b>
    </label>
  );
}

// ---------- the panel ----------
export function Studio({ incantly, tune, setTune, say, onLab, feeling, setFeeling }) {
  const [tab, setTab] = useState('head');
  const [lab, setLab] = useState(readLab);
  // Returns whether the browser kept it. Either way it works for now.
  const save = (next) => {
    setLab(next);
    const kept = writeLab(next);
    onLab();
    if (!kept) say('Not saved', 'This browser would not save it. It works until you reload.');
    return kept;
  };

  // ----- head -----
  const [headName, setHeadName] = useState('my-head');
  const [shape, setShape] = useState({ ...HEAD_PRESETS.Round, eyes: { ...EYES } });
  const applyHead = (next, name = headName) => {
    const n = slug(name) || 'my-head';
    setShape(next);
    if (BUILT_IN_HEADS.has(n)) {
      say('Pick another name', `${n} is one of Incantly's own heads. Give yours a new name.`);
      return;
    }
    defineHead(n, next);
    if (allowed(n, tune.body)) {
      if (tune.head !== n) setTune({ head: n });
      say(`Head: ${n}`, 'Drag the sliders. The face changes as you go.');
    } else say('Neck too wide', `The ${tune.body} body's neck does not fit this head. Make the head bigger or pick a slimmer body.`);
    onLab();
  };
  const saveHead = () => {
    const n = slug(headName) || 'my-head';
    if (BUILT_IN_HEADS.has(n)) {
      say('Not saved', `${n} is one of Incantly's own heads. Give yours a new name.`);
      return;
    }
    // Made now too, so a renamed or untouched head shows in the list before a reload.
    defineHead(n, shape);
    if (save({ ...lab, heads: { ...lab.heads, [n]: shape } })) say('Head saved', `${n} is in Tune → Head for every character.`);
  };

  // ----- feeling -----
  const [feelName, setFeelName] = useState('my-happy');
  const [from, setFrom] = useState('delighted');
  const [nums, setNums] = useState(() => seeded('delighted').nums);
  const [cols, setCols] = useState(() => seeded('delighted').cols);
  const [at, setAt] = useState({ pleasure: 0.9, arousal: 0.7, dominance: 0.3 });
  const tuneOf = (n, c) => ({ ...n, head: [c.top, c.mid, c.bottom], body: [c.chest, c.shoulder, c.base] });
  // A new starting feeling fills the sliders and colours with its own, so editing starts from it.
  const seedFrom = (f) => {
    const s = seeded(f);
    setNums(s.nums);
    setCols(s.cols);
    return s;
  };
  const applyFeeling = (n = nums, c = cols, a = at, f = from) => {
    const name = slug(feelName) || 'my-feeling';
    try {
      defineFeeling(name, tuneOf(n, c), a, f);
    } catch (e) {
      say('Move it a little', e.message.replace(/^incantly: /, ''));
      return;
    }
    onLab();
    incantly.feel(name, { over: 0.3 });
    setFeeling(name);
    say(`Feeling: ${name}`, 'Drag the sliders. The face changes as you go.');
  };
  const setNum = (k, v) => {
    const n = { ...nums, [k]: v };
    setNums(n);
    applyFeeling(n);
  };
  const setCol = (k, v) => {
    const c = { ...cols, [k]: v };
    setCols(c);
    applyFeeling(nums, c);
  };
  const saveFeeling = () => {
    const name = slug(feelName) || 'my-feeling';
    try {
      defineFeeling(name, tuneOf(nums, cols), at, from);
    } catch (e) {
      say('Not saved', e.message.replace(/^incantly: /, ''));
      return;
    }
    if (save({ ...lab, feelings: { ...lab.feelings, [name]: { tune: tuneOf(nums, cols), at, from } } })) say('Feeling saved', `${name} is in the Feeling list.`);
  };

  // ----- gesture -----
  const [gestName, setGestName] = useState('my-hop');
  const [gest, setGest] = useState({ ...GESTURE_PRESETS['Squash and hop'] });
  const playGesture = (g = gest) => {
    const name = slug(gestName) || 'my-gesture';
    defineGesture(name, g);
    onLab();
    if (!isTalking(incantly.state.activity)) incantly.speak();
    incantly.accent(name);
    say(`Gesture: ${name}`, 'Plays while it talks. Change a slider to play it again.');
  };
  const setG = (k, v) => {
    const g = { ...gest, [k]: v };
    setGest(g);
    playGesture(g);
  };
  const saveGesture = () => {
    const name = slug(gestName) || 'my-gesture';
    defineGesture(name, gest);
    if (save({ ...lab, gestures: { ...lab.gestures, [name]: gest } })) say('Gesture saved', `${name} is in the Gesture list.`);
  };

  const remove = (kind, name) => {
    const next = { ...lab, [kind]: { ...lab[kind] } };
    delete next[kind][name];
    if (save(next)) say('Removed', `${name} is gone after a reload.`);
  };
  const copyAll = async () => {
    await navigator.clipboard.writeText(JSON.stringify(lab, null, 2));
    say('Copied', 'Every saved head, feeling and gesture is on the clipboard as JSON.');
  };

  return (
    <section className="panel studio">
      <div className="tabs">
        {['head', 'feeling', 'gesture'].map((t) => (
          <button key={t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
        ))}
      </div>

      {tab === 'head' && (
        <>
          <label className="lbl">Name</label>
          <div className="row2">
            <input className="txt" value={headName} onChange={(e) => setHeadName(e.target.value)} />
            <button className="primary small" onClick={saveHead}>Save</button>
          </div>
          <label className="lbl">Start from</label>
          <div className="chips">
            {Object.entries(HEAD_PRESETS).map(([k, v]) => (
              <button key={k} className="chip" onClick={() => applyHead({ ...v, eyes: shape.eyes })}>{k}</button>
            ))}
          </div>
          <h3>Shape</h3>
          <Slider label="Height" value={shape.half} min={0.06} max={0.24} step={0.001} onChange={(v) => applyHead({ ...shape, half: v })} />
          <Slider label="Width" value={shape.wide} min={0.06} max={0.24} step={0.001} onChange={(v) => applyHead({ ...shape, wide: v })} />
          <Slider label="Widest point (chin → top)" value={shape.mid} min={-0.9} max={0.9} step={0.01} onChange={(v) => applyHead({ ...shape, mid: v })} />
          <Slider label="Bottom: pointy → boxy" value={shape.low} min={1} max={8} step={0.05} onChange={(v) => applyHead({ ...shape, low: v })} />
          <Slider label="Top: pointy → boxy" value={shape.high} min={1} max={8} step={0.05} onChange={(v) => applyHead({ ...shape, high: v })} />
          <h3>Eyes</h3>
          <Slider label="Apart" value={shape.eyes.x} min={0.15} max={0.75} step={0.01} onChange={(v) => applyHead({ ...shape, eyes: { ...shape.eyes, x: v } })} />
          <Slider label="Up / down" value={shape.eyes.y} min={-0.6} max={0.6} step={0.01} onChange={(v) => applyHead({ ...shape, eyes: { ...shape.eyes, y: v } })} />
          <Slider label="Width" value={shape.eyes.w} min={0.015} max={0.1} step={0.001} onChange={(v) => applyHead({ ...shape, eyes: { ...shape.eyes, w: v } })} />
          <Slider label="Height" value={shape.eyes.h} min={0.015} max={0.12} step={0.001} onChange={(v) => applyHead({ ...shape, eyes: { ...shape.eyes, h: v } })} />
          <Slider label="Tilt" value={shape.eyes.tilt} min={-30} max={30} step={1} onChange={(v) => applyHead({ ...shape, eyes: { ...shape.eyes, tilt: v } })} />
        </>
      )}

      {tab === 'feeling' && (
        <>
          <label className="lbl">Name</label>
          <div className="row2">
            <input className="txt" value={feelName} onChange={(e) => setFeelName(e.target.value)} />
            <button className="primary small" onClick={saveFeeling}>Save</button>
          </div>
          <label className="lbl">Start from</label>
          <select className="sel" value={from} onChange={(e) => { const f = e.target.value; setFrom(f); const s = seedFrom(f); applyFeeling(s.nums, s.cols, at, f); }}>
            {FEELING_NAMES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <h3>Colours</h3>
          <div className="swatches">
            {[['top', 'Top'], ['mid', 'Middle'], ['bottom', 'Chin']].map(([k, l]) => <span key={k}>{l} <input type="color" value={cols[k]} onChange={(e) => setCol(k, e.target.value)} /></span>)}
          </div>
          <div className="swatches">
            {[['chest', 'Chest'], ['shoulder', 'Shoulders'], ['base', 'Base']].map(([k, l]) => <span key={k}>{l} <input type="color" value={cols[k]} onChange={(e) => setCol(k, e.target.value)} /></span>)}
          </div>
          {FEELING_SLIDERS.map(([group, list]) => (
            <div key={group}>
              <h3>{group}</h3>
              {list.map(([k, l, min, max, step]) => <Slider key={k} label={l} value={nums[k]} min={min} max={max} step={step} onChange={(v) => setNum(k, v)} />)}
            </div>
          ))}
          <h3>Where it sits (for blends)</h3>
          {['pleasure', 'arousal', 'dominance'].map((k) => (
            <Slider key={k} label={k[0].toUpperCase() + k.slice(1)} value={at[k]} min={-1} max={1} step={0.05} onChange={(v) => { const a = { ...at, [k]: v }; setAt(a); applyFeeling(nums, cols, a); }} />
          ))}
        </>
      )}

      {tab === 'gesture' && (
        <>
          <label className="lbl">Name</label>
          <div className="row2">
            <input className="txt" value={gestName} onChange={(e) => setGestName(e.target.value)} />
            <button className="ghost small" onClick={() => playGesture()}>Play</button>
            <button className="primary small" onClick={saveGesture}>Save</button>
          </div>
          <label className="lbl">Start from</label>
          <div className="chips">
            {Object.entries(GESTURE_PRESETS).map(([k, v]) => (
              <button key={k} className="chip" onClick={() => { setGest({ ...v }); playGesture({ ...v }); }}>{k}</button>
            ))}
          </div>
          <h3>Move</h3>
          {GESTURE_SLIDERS.map(([k, l, min, max, step]) => <Slider key={k} label={l} value={gest[k]} min={min} max={max} step={step} onChange={(v) => setG(k, v)} />)}
          <label className="lbl row"><input type="checkbox" checked={gest.alternate} onChange={(e) => setG('alternate', e.target.checked)} /> Go the other way each time</label>
        </>
      )}

      <h3>Saved</h3>
      {['heads', 'feelings', 'gestures'].every((k) => Object.keys(lab[k]).length === 0) ? (
        <p className="muted">Nothing saved yet.</p>
      ) : (
        <div className="saved">
          {['heads', 'feelings', 'gestures'].flatMap((k) => Object.keys(lab[k]).map((n) => (
            <span key={k + n} className="saved-item">
              <em>{k.slice(0, -1)}</em> {n}
              <button className="x" title="Remove" onClick={() => remove(k, n)}>×</button>
            </span>
          )))}
        </div>
      )}
      <div className="tune-actions"><button className="ghost small" onClick={copyAll}>Copy all as JSON</button></div>
    </section>
  );
}
