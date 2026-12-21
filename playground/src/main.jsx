import { Component, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Incantly, createIncantly, useIncantly, FEELING_NAMES, ACCENT_NAMES, ACTIVITY_NAMES, FIGURE_NAMES, HEAD_NAMES, BODY_NAMES, LOOK_TIERS, POSE_NAMES, POSES, HAND_SHAPE_NAMES, DANCE_NAMES, DANCES, ROUTINE_NAMES, ROUTINES, BALL_SHAPE_NAMES, BALL_SURFACE_NAMES, BALL_MOTION_NAMES } from 'incantly-mascot';
import { isTalking } from 'incantly-core/activities.ts';
import { FIGURES, allowed } from 'incantly-core/parts/figure.ts';
import { Studio, loadLab } from './studio.jsx';
import { talkLive, LIVE_MODELS, LIVE_VOICES, LIVE_DEFAULTS } from './gemini.js';
import './style.css';

// saved heads, feelings and gestures go back into Incantly before any face is made
loadLab();

// ---------- words for each button ----------
const ACTIVITY_WORDS = {
  idle: ['Idle', 'Resting. It breathes and blinks.'],
  listening: ['Listening', 'Listening. It leans in and pays attention.'],
  thinking: ['Thinking', 'Thinking. Its eyes drift while it works it out.'],
  speaking: ['Speaking', 'Speaking. It moves as if talking. Gestures play now.'],
  working: ['Working', 'Working. After a moment it folds into a ball.'],
  reading: ['Reading', 'Reading. Its eyes go down to the page and drift across.'],
  searching: ['Searching', 'Searching. Its eyes swing out and the colours swirl as it hunts.'],
  explaining: ['Explaining', 'Explaining. It talks with its eyes to one side, at the work. Gestures play.'],
  encouraging: ['Encouraging', 'Encouraging. It leans in close with soft wide eyes. Gestures play.'],
  celebrating: ['Celebrating', 'Celebrating. Bright, fast colours and it stands tall. Gestures play.'],
};
const ACTIVITIES = ACTIVITY_NAMES.map((id) => ({ id, label: ACTIVITY_WORDS[id]?.[0] ?? id, says: ACTIVITY_WORDS[id]?.[1] ?? id, run: (v) => v.doing(id) }));
const FEELINGS = {
  calm: 'Calm and settled.', warm: 'Warm and friendly.', curious: 'Curious about what comes next.',
  unsure: 'Unsure of the answer.', delighted: 'Delighted, bright and happy.', startled: 'Startled, caught by surprise.',
  angry: 'Angry, tense and spiky.', deflated: 'Deflated after something went wrong.', docile: 'Docile, soft and gentle.',
  disdainful: 'Disdainful, cool and unimpressed.', neutral: 'Neutral, no strong feeling.',
  playful: 'Playful, cheeky and having fun.', proud: 'Proud, pleased with what was done.', sleepy: 'Sleepy, tired and slow.',
  focused: 'Focused, concentrating hard.', sad: 'Sad, unhappy or sorry.',
};
const GESTURES = {
  'up-nod': 'A quick upward nod.', 'hard-nod': 'A firm nod, a strong yes.', 'soft-nod': 'A gentle "mm-hm" nod.',
  'small-beat': 'A small beat on a word.', 'eye-lead': 'Eyes move first, the head follows.', 'body-lift': 'The body lifts, taking a breath.',
  reverse: 'A small move back.', gap: 'A short pause.', hold: 'It holds still.', take: 'A small double take.',
  shake: 'A head shake, no.', tilt: 'A puzzled head tilt.', 'look-away': 'It looks away, thinking.',
  glance: 'A quick glance aside.', 'lean-in': 'It leans in closer.',
  bounce: 'Two happy hops, a small win.', wiggle: 'A loose side to side rock, playful.', 'double-nod': 'Two quick nods: yes, exactly.',
  sigh: 'A slow breath out, sympathy.', peek: 'It leans and looks down at the work.',
};

// ---------- tuning ----------
const STORE_KEY = 'incantly-play-tunes-v1';
const baseTune = (figure) => ({
  head: FIGURES[figure].head,
  body: FIGURES[figure].body,
  spikiness: 0,
  restingMood: 'neutral',
  tintOn: false,
  tint: '#3D7BFF',
  turn: 0,
  feelingColours: {},
});
// Browser storage that may be blocked or full: a failed write or removal returns false and never throws.
const store = {
  set(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },
};
const loadTunes = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}');
  } catch {
    return {};
  }
};
const coloursOf = (t) => {
  const c = {};
  if (t.turn !== 0) c.turn = t.turn;
  if (t.tintOn) c.tint = t.tint;
  const f = Object.fromEntries(Object.entries(t.feelingColours).filter(([, v]) => v.on).map(([k, v]) => [k, [v.top, v.mid, v.bottom]]));
  if (Object.keys(f).length) c.feelings = f;
  return Object.keys(c).length ? c : undefined;
};

const pretty = (s) => s.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function Tile({ figure, tune, chosen, onPick }) {
  const colours = coloursOf(tune);
  const key = JSON.stringify([tune.head, tune.body, colours, tune.spikiness]);
  const incantly = useMemo(
    () => createIncantly({ head: tune.head, body: tune.body, restingMood: 'warm', followPointer: false, spikiness: tune.spikiness, ...(colours ? { colours } : {}) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return (
    <button className={`tile ${chosen ? 'on' : ''}`} onClick={() => onPick(figure)} aria-pressed={chosen} title={pretty(figure)}>
      <span className="tile-face"><Incantly key={key} incantly={incantly} label={`The ${figure} character`} /></span>
      <span className="tile-name">{pretty(figure)}</span>
    </button>
  );
}

// Talk live settings, kept in this browser only.
const LIVE_KEY = 'incantly-live-settings';
function loadLive() {
  try {
    return { ...LIVE_DEFAULTS, ...JSON.parse(localStorage.getItem(LIVE_KEY) ?? '{}') };
  } catch {
    return { ...LIVE_DEFAULTS };
  }
}

/** The Settings dialog: the Gemini key, the voice model and the voice. */
function Settings({ value, onSave, onClose }) {
  const [draft, setDraft] = useState(value);
  const [show, setShow] = useState(false);
  const known = LIVE_MODELS.some((m) => m.id === draft.model);
  const [other, setOther] = useState(!known);
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="settings-title">Settings</h2>
        <label className="field">
          <span>Gemini API key</span>
          <div className="row">
            <input type={show ? 'text' : 'password'} value={draft.key} placeholder="Paste your key" autoComplete="off" spellCheck={false} onChange={(e) => set({ key: e.target.value })} />
            <button className="ghost" type="button" onClick={() => setShow((s) => !s)}>{show ? 'Hide' : 'Show'}</button>
          </div>
          <small>Kept in this browser only. Empty uses the key in playground/.env.local.</small>
        </label>
        <label className="field">
          <span>Voice model</span>
          <select value={other ? 'other' : draft.model} onChange={(e) => (e.target.value === 'other' ? setOther(true) : (setOther(false), set({ model: e.target.value })))}>
            {LIVE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>{m.label} ({m.note})</option>
            ))}
            <option value="other">Other model id…</option>
          </select>
          {other && <input value={draft.model} placeholder="gemini-…" spellCheck={false} onChange={(e) => set({ model: e.target.value })} />}
        </label>
        <label className="field">
          <span>Voice</span>
          <select value={draft.voice} onChange={(e) => set({ voice: e.target.value })}>
            {LIVE_VOICES.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </label>
        <div className="row end">
          {value.key && <button className="ghost" type="button" onClick={() => onSave({ ...draft, key: '' })}>Forget key</button>}
          <button className="ghost" type="button" onClick={onClose}>Cancel</button>
          <button className="primary" type="button" onClick={() => onSave({ ...draft, model: draft.model.trim() || LIVE_DEFAULTS.model })}>Save</button>
        </div>
      </div>
    </div>
  );
}

function Chips({ items, active, onPick, disabled = () => false }) {
  return (
    <div className="chips">
      {items.map((it) => (
        <button key={it} className={`chip ${active === it ? 'on' : ''}`} disabled={disabled(it)} onClick={() => onPick(it)}>{pretty(it)}</button>
      ))}
    </div>
  );
}

/** A character's tune, with any head or body that no longer exists (or no longer fits) put back to its own. */
function tuneFor(tunes, figure) {
  const base = baseTune(figure);
  const t = { ...base, ...(tunes[figure] ?? {}) };
  const ok = HEAD_NAMES.includes(t.head) && BODY_NAMES.includes(t.body) && allowed(t.head, t.body);
  return ok ? t : { ...t, head: base.head, body: base.body };
}

/** Shows what went wrong and a way out, instead of a blank page. */
class Guard extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    const reset = () => {
      store.remove(STORE_KEY);
      store.remove('incantly-play-lab-v1');
      location.reload();
    };
    return (
      <div className="crash">
        <h1>Something in the saved settings broke the page</h1>
        <pre>{String(this.state.error?.message ?? this.state.error)}</pre>
        <button className="primary" onClick={reset}>Reset saved tunes and Studio, then reload</button>
      </div>
    );
  }
}

function App() {
  const [figure, setFigure] = useState('visitor');
  const [tunes, setTunes] = useState(loadTunes);
  const tune = tuneFor(tunes, figure);
  const colours = coloursOf(tune);
  const coloursKey = JSON.stringify(colours ?? null);

  // a new store only when the figure or the colours change; head, body, spikes and mood change in place
  const prev = useRef(null);
  // True while a live call or a Say hi owns what it is doing. Both end when the store is replaced.
  const owned = useRef(false);
  const incantly = useMemo(() => {
    const v = createIncantly({ head: tune.head, body: tune.body, followPointer: false, ...(colours ? { colours } : {}) });
    if (prev.current && prev.current.figure === figure) {
      const s = prev.current.incantly.state;
      // A call or greeting ends with the old store, so talking it owned becomes rest. An activity picked by hand stays.
      const talking = ['speaking', 'listening', 'thinking'].includes(s.activity);
      const activity = owned.current && talking ? 'idle' : s.activity;
      // A ball booked for working keeps its time; one called off (by a dance, or Figure picked by hand) stays off.
      const ballDue = prev.current.incantly.ballDue();
      // Everything it was doing carries over: its hands, its ball, its dance.
      v.load({ activity, form: s.form, ballDue, spikiness: s.spikiness, hands: s.hands, pointAt: s.pointAt, handShape: s.handShape, ball: s.ball, dance: s.dance, routine: s.routine, talkingHands: s.talkingHands, mouth: s.mouth, mouthStyle: s.mouthStyle, handsUntil: s.handsUntil });
    }
    return v;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [figure, coloursKey]);
  prev.current = { figure, incantly };
  const state = useIncantly(incantly);

  const [feeling, setFeeling] = useState('neutral');
  const [gesture, setGesture] = useState(null);
  const [caption, setCaption] = useState({ title: 'Ready', text: 'Pick a character on the left, then press anything on the right.' });
  const [touring, setTouring] = useState(false);
  const [, setLabVersion] = useState(0);
  const [leftTab, setLeftTab] = useState('tune');
  // the art style: `?look=anime` opens with one
  const [look, setLook] = useState(() => new URLSearchParams(location.search).get('look') ?? 'none');
  const [lookAmount, setLookAmount] = useState(1);
  const [lookSize, setLookSize] = useState(1);
  const [lookInk, setLookInk] = useState({ on: false, ink: '#141826', paper: '#fffaf0' });
  const tourId = useRef(0);
  // Talk live with Gemini: the call, and the last lines said.
  const live = useRef(null);
  const [liveOn, setLiveOn] = useState(false);
  const [liveLog, setLiveLog] = useState([]);
  const [liveSettings, setLiveSettings] = useState(loadLive);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const saveSettings = (next) => {
    setLiveSettings(next);
    const kept = store.set(LIVE_KEY, JSON.stringify(next));
    setSettingsOpen(false);
    const named = LIVE_MODELS.find((m) => m.id === next.model)?.label ?? next.model;
    setCaption({ title: kept ? 'Settings saved' : 'Settings not saved', text: `${kept ? '' : 'This browser would not keep them, so they last until you reload. '}Talk live uses ${named}${next.voice !== 'Default' ? ` with the ${next.voice} voice` : ''}${next.key ? '' : ', with the key from .env.local'}.` });
  };
  const hear = ({ kind, text }) =>
    setLiveLog((log) => {
      const last = log[log.length - 1];
      // Words of one speaker arrive in pieces: keep adding to the same line.
      if (last && last.kind === kind && (kind === 'user' || kind === 'model')) return [...log.slice(0, -1), { kind, text: last.text + text }];
      return [...log, { kind, text }].slice(-8);
    });
  // While a call is starting there is no handle yet: a Hang up then is remembered and the call is ended as it arrives.
  const starting = useRef(null);
  const hangUp = () => {
    if (starting.current) {
      starting.current.cancelled = true;
      return;
    }
    live.current?.stop();
  };
  const toggleLive = async () => {
    if (live.current || starting.current) {
      hangUp();
      return;
    }
    setLiveLog([]);
    setLiveOn(true);
    owned.current = true;
    const start = { cancelled: false, ended: false };
    starting.current = start;
    // The store this call belongs to. A call on a store that has since been replaced no longer owns anything.
    const store = incantly;
    const current = () => prev.current?.incantly === store;
    let call = null;
    try {
      call = await talkLive(incantly, (event) => {
        hear(event);
        // Only the end of the call lets go of it. An error alone may leave it running.
        if (event.kind === 'ended') {
          start.ended = true;
          if (call && live.current === call) live.current = null;
          if (current()) {
            owned.current = false;
            setLiveOn(false);
          }
        }
      }, liveSettings);
      if (start.ended) return;
      live.current = call;
      if (start.cancelled) call.stop();
    } catch (error) {
      hear({ kind: 'error', text: error.message });
      if (current()) {
        owned.current = false;
        setLiveOn(false);
      }
    } finally {
      if (starting.current === start) starting.current = null;
    }
  };
  // A new store (another character, or new colours) ends the call.
  useEffect(() => () => {
    if (live.current || starting.current) setCaption({ title: 'Call ended', text: 'A new character or new colours ends the live call. Press Talk live again.' });
    hangUp();
    live.current = null;
    // The call is over for the new store: it no longer holds the controls or the activity.
    starting.current = null;
    owned.current = false;
    setLiveOn(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incantly]);

  // keep the live store in step with the tune
  useEffect(() => {
    if (state.head !== tune.head || state.body !== tune.body) incantly.character({ head: tune.head, body: tune.body });
    incantly.setSpikiness(tune.spikiness);
    incantly.setRestingMood(tune.restingMood);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incantly, tune.head, tune.body, tune.spikiness, tune.restingMood]);

  useEffect(() => {
    if (!store.set(STORE_KEY, JSON.stringify(tunes))) setCaption({ title: 'Not saved', text: 'This browser would not save the tune. It works until you reload.' });
  }, [tunes]);

  // a new store (new colours) shows the feeling that was picked, at once
  const feelingRef = useRef('neutral');
  // Only new colours on the same character keep the feeling; a new character starts neutral.
  const replayFigure = useRef(figure);
  useEffect(() => {
    if (replayFigure.current === figure && feelingRef.current !== 'neutral') incantly.feel(feelingRef.current, { over: 0.2 });
    replayFigure.current = figure;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incantly]);
  // A new store ends the tour, whose steps would act on the old one.
  useEffect(() => () => {
    tourId.current += 1;
    setTouring(false);
  }, [incantly]);

  useEffect(() => {
    feelingRef.current = 'neutral';
    setFeeling('neutral');
    setGesture(null);
  }, [figure]);

  const setTune = (patch) => setTunes((all) => ({ ...all, [figure]: { ...tune, ...patch } }));
  const resetTune = () => {
    setTunes((all) => {
      const next = { ...all };
      delete next[figure];
      return next;
    });
    setCaption({ title: 'Tune reset', text: `${pretty(figure)} is back to how it came.` });
  };

  // The end of a Say hi. Any later activity, greeting, reset or new store calls it off, so it never undoes them.
  const greetingEnd = useRef(null);
  const endGreeting = () => {
    if (greetingEnd.current) clearTimeout(greetingEnd.current);
    greetingEnd.current = null;
    if (!live.current && !starting.current) owned.current = false;
  };
  useEffect(() => endGreeting, [incantly]);
  const sayHi = () => {
    endGreeting();
    incantly.speak();
    incantly.feel('warm', { over: 0.4, hold: 3 });
    incantly.hands('wave', { hold: 2.2 });
    const store = incantly;
    owned.current = true;
    greetingEnd.current = setTimeout(() => {
      greetingEnd.current = null;
      if (!live.current && !starting.current) owned.current = false;
      if (store.state.activity === 'speaking') store.idle();
    }, 3000);
    setCaption({ title: 'Say hi', text: 'It says hi and waves. When the hello is over the hand drops by itself.' });
  };
  const doActivity = (a) => {
    endGreeting();
    a.run(incantly);
    setCaption({ title: a.label, text: a.says });
  };
  const doFeeling = (f) => {
    incantly.feel(f, { over: 0.6 });
    feelingRef.current = f;
    setFeeling(f);
    setCaption({ title: pretty(f), text: FEELINGS[f] ?? 'Made in the studio.' });
  };
  const doGesture = (g) => {
    if (!isTalking(incantly.state.activity)) incantly.speak();
    incantly.accent(g);
    setGesture(g);
    setCaption({ title: pretty(g), text: `${GESTURES[g] ?? 'Made in the studio.'} It plays while it talks.` });
  };
  const doForm = (f) => {
    incantly.form(f);
    setCaption({ title: f === 'ball' ? 'Ball' : 'Figure', text: f === 'ball' ? 'It folds into a glowing ball.' : 'It stands as a full figure.' });
  };
  const reset = () => {
    endGreeting();
    tourId.current += 1;
    setTouring(false);
    incantly.idle();
    incantly.feel(null);
    incantly.dance(null);
    incantly.routine(null);
    incantly.hands('away');
    incantly.form('figure');
    feelingRef.current = 'neutral';
    setFeeling('neutral');
    setGesture(null);
    setCaption({ title: 'Reset', text: 'Back to rest.' });
  };
  const tour = async () => {
    const id = ++tourId.current;
    setTouring(true);
    const steps = [...ACTIVITIES.map((a) => () => doActivity(a)), () => doForm('figure'), ...FEELING_NAMES.map((f) => () => doFeeling(f)), ...ACCENT_NAMES.map((g) => () => doGesture(g))];
    for (const step of steps) {
      if (tourId.current !== id) return;
      step();
      await sleep(1800);
    }
    if (tourId.current === id) reset();
  };

  const fc = tune.feelingColours[feeling] ?? { on: false, top: '#3DDC97', mid: '#3D7BFF', bottom: '#99CDFC' };
  const setFc = (patch) => setTune({ feelingColours: { ...tune.feelingColours, [feeling]: { ...fc, ...patch } } });
  const [copied, setCopied] = useState(false);
  const copyTune = async () => {
    const out = { name: figure, head: tune.head, body: tune.body, spikiness: tune.spikiness, restingMood: tune.restingMood, colours: colours ?? {} };
    await navigator.clipboard.writeText(JSON.stringify(out, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="app">
      <header className="nav">
        <div className="brand"><span className="dot" />incantly <span className="tag">Incantly lab</span></div>
        <div className="nav-actions">
          <button className={liveOn ? 'primary' : 'ghost'} onClick={toggleLive}>{liveOn ? 'Hang up' : 'Talk live (Gemini)'}</button>
          <button className="ghost" onClick={() => setSettingsOpen(true)} disabled={liveOn} title={liveOn ? 'Hang up to change the settings' : 'Gemini key, voice model and voice'}>Settings</button>
          <button className="primary" onClick={touring ? reset : tour}>{touring ? 'Stop tour' : 'Play the tour'}</button>
          <button className="ghost" onClick={reset}>Reset</button>
        </div>
      </header>

      <main className="cols">
        {/* left: characters and their tune */}
        <aside className="side">
          <section className="panel">
            <h2>Characters</h2>
            <div className="tiles">
              {FIGURE_NAMES.map((f) => (
                <Tile key={f} figure={f} tune={tuneFor(tunes, f)} chosen={f === figure} onPick={setFigure} />
              ))}
            </div>
          </section>

          <div className="tabs big">
            <button className={`tab ${leftTab === 'tune' ? 'on' : ''}`} onClick={() => setLeftTab('tune')}>Tune</button>
            <button className={`tab ${leftTab === 'studio' ? 'on' : ''}`} onClick={() => setLeftTab('studio')}>Studio</button>
          </div>
          {leftTab === 'studio' && (
            <Studio
              incantly={incantly}
              tune={tune}
              setTune={setTune}
              say={(title, text) => setCaption({ title, text })}
              onLab={() => setLabVersion((v) => v + 1)}
              feeling={feeling}
              setFeeling={(f) => { feelingRef.current = f; setFeeling(f); }}
            />
          )}
          {leftTab === 'tune' && <section className="panel tune">
            <div className="tune-head">
              <h2>Tune {pretty(figure)}</h2>
              {tunes[figure] && <span className="badge">edited</span>}
            </div>

            <label className="lbl">Head</label>
            <Chips items={HEAD_NAMES} active={tune.head} onPick={(h) => setTune({ head: h })} disabled={(h) => !allowed(h, tune.body)} />

            <label className="lbl">Body</label>
            <Chips items={BODY_NAMES} active={tune.body} onPick={(b) => setTune({ body: b })} disabled={(b) => !allowed(tune.head, b)} />

            <label className="lbl">Spikes <span className="val">{tune.spikiness.toFixed(2)}</span></label>
            <input type="range" min="0" max="1" step="0.05" value={tune.spikiness} onChange={(e) => setTune({ spikiness: Number(e.target.value) })} />

            <label className="lbl">Resting mood</label>
            <select value={tune.restingMood} onChange={(e) => setTune({ restingMood: e.target.value })}>
              {FEELING_NAMES.map((f) => <option key={f} value={f}>{pretty(f)}</option>)}
            </select>

            <label className="lbl">Colour shift <span className="val">{tune.turn}°</span></label>
            <input type="range" min="-180" max="180" step="5" value={tune.turn} onChange={(e) => setTune({ turn: Number(e.target.value) })} />

            <label className="lbl row">
              <input type="checkbox" checked={tune.tintOn} onChange={(e) => setTune({ tintOn: e.target.checked })} /> Tint every feeling
              <input type="color" value={tune.tint} disabled={!tune.tintOn} onChange={(e) => setTune({ tint: e.target.value })} />
            </label>

            <label className="lbl row">
              <input type="checkbox" checked={fc.on} onChange={(e) => setFc({ on: e.target.checked })} /> Own colours for <b>{pretty(feeling)}</b>
            </label>
            <div className={`swatches ${fc.on ? '' : 'off'}`}>
              <span>Top <input type="color" value={fc.top} disabled={!fc.on} onChange={(e) => setFc({ top: e.target.value })} /></span>
              <span>Middle <input type="color" value={fc.mid} disabled={!fc.on} onChange={(e) => setFc({ mid: e.target.value })} /></span>
              <span>Bottom <input type="color" value={fc.bottom} disabled={!fc.on} onChange={(e) => setFc({ bottom: e.target.value })} /></span>
            </div>

            <div className="tune-actions">
              <button className="ghost small" onClick={resetTune} disabled={!tunes[figure]}>Reset tune</button>
              <button className="ghost small" onClick={copyTune}>{copied ? 'Copied' : 'Copy settings'}</button>
            </div>
          </section>}
        </aside>

        {/* centre: the face */}
        <section className="centre">
          <div className="stage">
            <div className="pills">
              <span className="pill">{pretty(figure)}</span>
              <span className="pill">{pretty(state.activity)}</span>
              <span className="pill">{pretty(feeling)}</span>
              {state.form === 'ball' && <span className="pill">Ball</span>}
            </div>
            <div className="face">
              <Incantly
                key={`${figure}-${coloursKey}`}
                incantly={incantly}
                look={look}
                lookAmount={lookAmount}
                lookSize={lookSize}
                {...(lookInk.on ? { lookInk: lookInk.ink, lookPaper: lookInk.paper } : {})}
                label={`The ${figure} character`}
              />
            </div>
          </div>
          <div className="caption" aria-live="polite">
            <strong>{caption.title}</strong>
            <span>{caption.text}</span>
          </div>
          {liveLog.length > 0 && (
            <div className="live-log" aria-live="polite">
              {liveLog.map((line, i) => (
                <div key={i} className={`live-${line.kind}`}>
                  <b>{{ user: 'You', model: 'Incantly', tool: 'Body', status: 'Live', ended: 'Live', error: 'Problem' }[line.kind]}</b> {line.text}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* right: what it does */}
        <aside className="side">
          <section className="panel">
            <h2>Activity</h2>
            <div className="chips">
              {ACTIVITIES.map((a) => (
                <button key={a.id} className={`chip ${state.activity === a.id ? 'on' : ''}`} onClick={() => doActivity(a)}>{a.label}</button>
              ))}
            </div>
            <h2>Form</h2>
            <div className="chips">
              <button className={`chip ${state.form === 'figure' ? 'on' : ''}`} onClick={() => doForm('figure')}>Figure</button>
              <button className={`chip ${state.form === 'ball' ? 'on' : ''}`} onClick={() => doForm('ball')}>Ball</button>
            </div>
            {[['shape', 'Ball shape', BALL_SHAPE_NAMES], ['surface', 'Ball surface', BALL_SURFACE_NAMES], ['motion', 'Ball motion', BALL_MOTION_NAMES]].map(([part, title, names]) => (
              <div key={part}>
                <label className="lbl">{title}</label>
                <Chips items={names} active={state.ball?.[part]} onPick={(v) => {
                  incantly.setBall({ [part]: v });
                  if (state.form !== 'ball') incantly.form('ball');
                  setCaption({ title: `Ball ${part}: ${pretty(v)}`, text: 'The ball it folds into while it works.' });
                }} />
              </div>
            ))}
          </section>
          <section className="panel">
            <h2>Feeling</h2>
            <Chips items={FEELING_NAMES} active={feeling} onPick={doFeeling} />
          </section>
          <section className="panel">
            <h2>Gesture</h2>
            <Chips items={ACCENT_NAMES} active={gesture} onPick={doGesture} />
          </section>
          <section className="panel">
            <h2>Hands</h2>
            <Chips items={POSE_NAMES} active={state.hands} onPick={(h) => { incantly.hands(h); setCaption({ title: pretty(h), text: POSES[h]?.means ? `Hands: ${POSES[h].means}.` : 'Hands made in the studio.' }); }} />
            <div className="chips">
              <button className="chip" onClick={sayHi}>Say hi</button>
            </div>
            <label className="lbl">Mouth</label>
            <Chips items={['open', 'line']} active={state.mouthStyle} onPick={(s) => { incantly.mouth(true); incantly.mouthStyle(s); setCaption({ title: s === 'line' ? 'Line mouth' : 'Open mouth', text: s === 'line' ? 'A white line that does not open with the words. On each word it stretches and smiles. A startled face still shows a small o.' : 'A line at rest. Talking, it opens with the sound, syllable by syllable.' }); }} />
            <label className="lbl"><input type="checkbox" checked={state.mouth} onChange={(e) => { incantly.mouth(e.target.checked); setCaption({ title: 'Mouth', text: e.target.checked ? 'It smiles or frowns with the feeling and opens with each word.' : 'No mouth: the eyes show the feeling alone.' }); }} /> Show the mouth</label>
            <label className="lbl"><input type="checkbox" checked={state.talkingHands} onChange={(e) => { incantly.talkingHands(e.target.checked); setCaption({ title: 'Talking hands', text: e.target.checked ? 'While it speaks with its hands free, they come up and move with the words.' : 'The hands stay down while it speaks.' }); }} /> Talking hands</label>
            <label className="lbl">Hand shape</label>
            <Chips items={HAND_SHAPE_NAMES} active={state.handShape} onPick={(s) => { incantly.handShape(s); if (state.hands === 'away') incantly.hands('wave'); setCaption({ title: `${pretty(s)} hands`, text: 'A different shape of hand. Every pose works with it.' }); }} />
            <label className="lbl">Dance</label>
            <Chips items={['stop', ...DANCE_NAMES]} active={state.dance ?? (state.routine ? null : 'stop')} onPick={(d) => {
              if (d === 'stop') { incantly.dance(null); setCaption({ title: 'Stop dancing', text: 'The dance eases out over half a second.' }); return; }
              incantly.dance(d);
              setCaption({ title: pretty(d), text: `Dance: ${DANCES[d].means}, at 112 beats a minute.` });
            }} />
            <label className="lbl">Routine</label>
            <Chips items={ROUTINE_NAMES} active={ROUTINE_NAMES.find((r) => JSON.stringify(ROUTINES[r]) === JSON.stringify(state.routine))} onPick={(r) => {
              incantly.routine(r);
              setCaption({ title: pretty(r), text: `Routine: ${ROUTINES[r].map((s) => pretty(s.dance)).join(', then ')}. It loops, and each dance blends into the next.` });
            }} />
            <label className="lbl">Point at</label>
            <div className="point-pad">
              {[[-1, 1], [0, 1], [1, 1], [-1, 0], [0, 0], [1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, y]) => (
                <button key={`${x}${y}`} className="chip" title={`Point ${x}, ${y}`} onClick={() => {
                  if (x === 0 && y === 0) { incantly.point(null); setCaption({ title: 'Hands away', text: 'The hands fade out.' }); return; }
                  incantly.point({ x, y });
                  setCaption({ title: 'Point', text: 'The hand on that side reaches out and points there.' });
                }}>{x === 0 && y === 0 ? '·' : ['↖', '↑', '↗', '←', '', '→', '↙', '↓', '↘'][(1 - y) * 3 + (x + 1)] ?? ''}</button>
              ))}
            </div>
          </section>
          <section className="panel">
            <h2>Style</h2>
            <div className="chips">
              <button className={`chip ${look === 'none' ? 'on' : ''}`} onClick={() => setLook('none')}>Incantly</button>
            </div>
            {[['easy', 'Simple'], ['outline', 'Lines'], ['paint', 'Painted']].map(([tier, title]) => (
              LOOK_TIERS[tier].length > 0 && (
                <div key={tier}>
                  <label className="lbl">{title}</label>
                  <Chips items={LOOK_TIERS[tier]} active={look} onPick={(l) => { setLook(l); setCaption({ title: pretty(l), text: 'An art style. The face keeps moving in it.' }); }} />
                </div>
              )
            ))}
            <div className="tune">
              <label className="lbl">Strength <span className="val">{lookAmount.toFixed(2)}</span></label>
              <input type="range" min="0" max="1" step="0.05" value={lookAmount} onChange={(e) => setLookAmount(Number(e.target.value))} />
              <label className="lbl">Size <span className="val">{lookSize.toFixed(2)}</span></label>
              <input type="range" min="0.4" max="3" step="0.05" value={lookSize} onChange={(e) => setLookSize(Number(e.target.value))} />
              <label className="lbl row">
                <input type="checkbox" checked={lookInk.on} onChange={(e) => setLookInk({ ...lookInk, on: e.target.checked })} /> My own ink and paper
                <input type="color" value={lookInk.ink} disabled={!lookInk.on} onChange={(e) => setLookInk({ ...lookInk, ink: e.target.value })} />
                <input type="color" value={lookInk.paper} disabled={!lookInk.on} onChange={(e) => setLookInk({ ...lookInk, paper: e.target.value })} />
              </label>
            </div>
          </section>
        </aside>
      </main>
      {settingsOpen && <Settings value={liveSettings} onSave={saveSettings} onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<Guard><App /></Guard>);
