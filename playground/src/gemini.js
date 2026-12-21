// Talk live with a Gemini Live model over its WebSocket (BidiGenerateContent), with Incantly as the face.
// The microphone goes up as 16 kHz PCM; Gemini's voice comes back as 24 kHz PCM and is played here. While it plays,
// its loudness drives incantly.voice(), so the head and the talking hands move with each word. Gemini calls the express
// tool for its feelings, gestures, hand poses and dances.
import { expressTool } from 'incantly-mascot';

/** The Live models that speak over this WebSocket, for the Settings dropdown. */
export const LIVE_MODELS = [
  { id: 'gemini-3.8-live', label: 'Gemini 3.8 Live', note: 'fast voice, built-in reasoning' },
  { id: 'gemini-3.8-live-extended-thinking', label: 'Gemini 3.8 Live Extended Thinking', note: 'thinks more, a little slower' },
  { id: 'gemini-live-1', label: 'Gemini Live 1', note: 'production voice agents' },
  { id: 'gemini-4-live', label: 'Gemini 4 Live', note: 'older apps' },
  { id: 'gemini-3.1-flash-live-preview', label: 'Gemini 3.1 Flash Live (preview)', note: 'preview' },
];
/** Some of the preset voices. Default leaves it to the model (Zephyr). */
export const LIVE_VOICES = ['Default', 'Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede', 'Leda', 'Orus'];
export const LIVE_DEFAULTS = { key: '', model: 'gemini-3.8-live', voice: 'Default' };
const URL_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';

const PROMPT = `You are Incantly, a small glowing character on the user's screen. You talk with the user by voice.
Keep replies short and friendly, a sentence or two, like a real conversation.
You have a body the user can see. Use the express tool to show it: call it at the start of each reply with how you feel,
and again whenever your feeling changes. Add a gesture when it fits the words. Use "hands" when a pose says it better than words
(thumbs-up for a right answer, think while you work something out, palms-up for "it depends"), and send "away" after.
If the user asks you to dance, or something calls for a celebration, send a dance or a routine, and "stop" when it is time to stop.
Your body follows your voice by itself: your hands move as you talk, and a stressed word lifts them. Your feeling decides how:
send your real feeling with express whenever your tone changes. Firm, annoyed or cross (low pleasure, high arousal) makes your
hands sharp, a raised hand or a wagging finger; happy and excited makes them wide; quiet or sorry keeps them small and low.
Let your voice and your feeling match: if you sound annoyed, say so with express too.`;

// Gemini's function declarations take an OpenAPI-style schema, which has no additionalProperties.
const forGemini = (schema) => {
  const { additionalProperties, ...rest } = schema;
  return rest;
};

// The microphone's frames, turned into 16-bit numbers in the audio thread.
const WORKLET = `
class Mic extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      const out = new Int16Array(ch.length);
      for (let i = 0; i < ch.length; i++) out[i] = Math.max(-1, Math.min(1, ch[i])) * 0x7fff;
      this.port.postMessage(out.buffer, [out.buffer]);
    }
    return true;
  }
}
registerProcessor('mic', Mic);`;

const toBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};
const fromBase64 = (data) => {
  const text = atob(data);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes.buffer;
};

/**
 * Starts a live talk. `onEvent` hears { kind: 'status' | 'user' | 'model' | 'tool' | 'error' | 'ended', text }; 'ended' comes once, when it is over.
 * `settings` has the key (or empty, for the one in .env.local), the model's id and a voice name or Default.
 * Returns { stop } to hang up.
 */
export async function talkLive(incantly, onEvent, settings = LIVE_DEFAULTS) {
  const model = settings.model?.trim() || LIVE_DEFAULTS.model;
  const voice = settings.voice && settings.voice !== 'Default' ? settings.voice : null;
  const named = LIVE_MODELS.find((m) => m.id === model)?.label ?? model;
  const say = (kind, text) => onEvent?.({ kind, text });
  const tool = expressTool(incantly);
  let socket = null;
  let stopped = false;
  let mic = null;
  let micContext = null;
  let raf = 0;

  // Playback: chunks are queued back to back. An analyser on the way out measures how loud it is just now.
  const speaker = new AudioContext({ sampleRate: 24000 });
  const analyser = speaker.createAnalyser();
  analyser.fftSize = 512;
  analyser.connect(speaker.destination);
  const samples = new Float32Array(analyser.fftSize);
  let playAt = 0;
  const playing = new Set();
  let speaking = false;
  let turnDone = false;

  const play = (pcm) => {
    const ints = new Int16Array(pcm);
    const buffer = speaker.createBuffer(1, ints.length, 24000);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < ints.length; i++) ch[i] = ints[i] / 0x8000;
    const source = speaker.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);
    playAt = Math.max(playAt, speaker.currentTime + 0.03);
    source.start(playAt);
    playAt += buffer.duration;
    playing.add(source);
    source.onended = () => {
      playing.delete(source);
      if (playing.size === 0 && turnDone) finishSpeaking();
    };
    if (!speaking) {
      speaking = true;
      incantly.speak();
    }
  };
  const silence = () => {
    for (const source of playing) {
      source.onended = null;
      try {
        source.stop();
      } catch {}
    }
    playing.clear();
    playAt = 0;
  };
  const finishSpeaking = () => {
    speaking = false;
    turnDone = false;
    incantly.voice(null);
    if (!stopped) incantly.listen();
  };

  // The voice's loudness, every frame, for the head and the talking hands.
  // The tone: how loud and how lively the voice has been over the last couple of seconds. When the model has not sent a
  // feeling for a while, the tone moves how stirred up the face is (arousal) and leaves the rest of its feeling alone.
  let energy = 0;
  let swing = 0;
  let lastLevel = 0;
  let lastFeltAt = 0;
  let lastToneAt = 0;
  const measure = () => {
    raf = requestAnimationFrame(measure);
    if (!speaking) return;
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const s of samples) sum += s * s;
    const level = Math.min(1, Math.sqrt(sum / samples.length) * 5);
    incantly.voice(level);
    energy += (level - energy) * 0.02;
    swing += (Math.abs(level - lastLevel) - swing) * 0.02;
    lastLevel = level;
    const now = performance.now();
    if (now - lastFeltAt > 3000 && now - lastToneAt > 1000) {
      lastToneAt = now;
      const held = incantly.state.feeling;
      const feel = held ?? incantly.state.restingMood;
      const arousal = Math.max(-0.4, Math.min(0.9, -0.4 + energy * 1.6 + swing * 6));
      // The nudge keeps the feeling's own time: a held feeling keeps the rest of its hold, one kept for good stays,
      // and a nudge from the resting mood lasts a few seconds, so the resting mood is never replaced.
      const left = held === null ? 3 : held.until === null ? null : (held.until - Date.now()) / 1000;
      if ((left === null || left > 0.3) && Math.abs(arousal - feel.arousal) > 0.15) {
        const pad = { pleasure: feel.pleasure, arousal: feel.arousal + (arousal - feel.arousal) * 0.5, dominance: feel.dominance };
        incantly.feel(pad, left === null ? { over: 0.8 } : { over: 0.8, hold: left });
      }
    }
  };
  // Marks in the words: a question tips the head, an exclamation nods hard, and a sentence that starts with "No" shakes it.
  let lastMarkAt = 0;
  // Signs the words call for, made as they are said: "hi" waves and "bye" waves, then the hand drops by itself.
  // A pose the model picked itself a moment ago is left alone.
  let lastHandsAt = 0;
  let lastSignAt = 0;
  const SIGNS = [
    { words: /\b(hi|hello|hey|hiya|good (morning|afternoon|evening)|welcome)\b/i, pose: 'wave' },
    { words: /\b(bye|goodbye|see you|take care)\b/i, pose: 'wave' },
    { words: /\b(well done|great job|nice work|perfect|exactly|correct)\b/i, pose: 'thumbs-up' },
  ];
  const signs = (text) => {
    const now = performance.now();
    if (now - lastHandsAt < 2500 || now - lastSignAt < 3000) return;
    const sign = SIGNS.find((s) => s.words.test(text));
    if (!sign) return;
    lastSignAt = now;
    try {
      incantly.hands(sign.pose, { hold: 2.2 });
    } catch {}
  };
  const marks = (text) => {
    signs(text);
    const now = performance.now();
    if (!speaking || now - lastMarkAt < 1200) return;
    const kind = /\?/.test(text) ? 'tilt' : /!/.test(text) ? 'hard-nod' : /(^|[.!?]\s+)no\b/i.test(text) ? 'shake' : null;
    if (!kind) return;
    lastMarkAt = now;
    try {
      incantly.accent(kind);
    } catch {}
  };
  raf = requestAnimationFrame(measure);

  const handle = async (event) => {
    const raw = typeof event.data === 'string' ? event.data : await event.data.text();
    const msg = JSON.parse(raw);
    if (msg.setupComplete) {
      say('status', 'Connected. Incantly says hello first, then it is your turn.');
      incantly.listen();
      // Something to say at once, so the session is not idle and the user hears it work.
      socket.send(JSON.stringify({ realtimeInput: { text: 'The user just opened the call. Greet them in one short sentence and wave.' } }));
      await startMic();
      return;
    }
    if (msg.goAway) say('status', 'Gemini will close the session soon.');
    const content = msg.serverContent;
    if (content) {
      if (content.interrupted) {
        // The user spoke over it: stop at once and listen.
        silence();
        speaking = false;
        turnDone = false;
        incantly.voice(null);
        incantly.listen();
      }
      for (const part of content.modelTurn?.parts ?? []) {
        if (part.inlineData?.data) play(fromBase64(part.inlineData.data));
      }
      if (content.inputTranscription?.text) say('user', content.inputTranscription.text);
      if (content.outputTranscription?.text) {
        say('model', content.outputTranscription.text);
        marks(content.outputTranscription.text);
      }
      if (content.turnComplete) {
        turnDone = true;
        if (playing.size === 0 && speaking) finishSpeaking();
      }
    }
    if (msg.toolCall?.functionCalls) {
      const functionResponses = msg.toolCall.functionCalls.map((call) => {
        if (call.name === tool.name) {
          lastFeltAt = performance.now();
          if (call.args?.hands) lastHandsAt = lastFeltAt;
        }
        const result = call.name === tool.name ? tool.run(call.args ?? {}) : `No tool named ${call.name}.`;
        say('tool', result);
        return { id: call.id, name: call.name, response: { result } };
      });
      socket?.send(JSON.stringify({ toolResponse: { functionResponses } }));
    }
  };

  // The microphone. Each part is kept as soon as it is made, so hanging up at any point lets it go,
  // and a part that arrives after hanging up is let go at once.
  const startMic = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    if (stopped) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    mic = stream;
    micContext = new AudioContext({ sampleRate: 16000 });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    try {
      await micContext.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    if (stopped) return;
    const node = new AudioWorkletNode(micContext, 'mic');
    // Send about every 100 ms rather than every 8 ms frame.
    let held = [];
    let size = 0;
    node.port.onmessage = ({ data }) => {
      held.push(new Int16Array(data));
      size += data.byteLength / 2;
      if (size < 1600 || socket?.readyState !== WebSocket.OPEN) return;
      const joined = new Int16Array(size);
      let at = 0;
      for (const chunk of held) {
        joined.set(chunk, at);
        at += chunk.length;
      }
      held = [];
      size = 0;
      socket.send(JSON.stringify({ realtimeInput: { audio: { data: toBase64(joined.buffer), mimeType: 'audio/pcm;rate=16000' } } }));
    };
    micContext.createMediaStreamSource(stream).connect(node);
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    silence();
    mic?.getTracks().forEach((t) => t.stop());
    micContext?.close();
    speaker.close();
    if (socket && socket.readyState <= WebSocket.OPEN) socket.close(1000, 'Done');
    incantly.voice(null);
    incantly.idle();
    // The one event that says the call is over: the page can let go of it now.
    say('ended', 'Hung up.');
  };

  try {
    say('status', 'Getting a token…');
    const res = await fetch('/api/gemini-token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: settings.key ?? '' }) });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error ?? `token request failed (${res.status})`);
    say('status', `Connecting to ${named}…`);
    socket = new WebSocket(`${URL_BASE}?access_token=${encodeURIComponent(body.token)}`);
    socket.onopen = () => {
      socket.send(JSON.stringify({
        setup: {
          model: `models/${model}`,
          generationConfig: { responseModalities: ['AUDIO'], ...(voice ? { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } : {}) },
          systemInstruction: { parts: [{ text: PROMPT }] },
          tools: [{ functionDeclarations: [{ name: tool.name, description: tool.description, parameters: forGemini(tool.schema) }] }],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      }));
    };
    // A message that cannot be handled (the microphone refused, say) ends the call rather than leaving half of it running.
    socket.onmessage = (event) =>
      handle(event).catch((error) => {
        say('error', error.message);
        stop();
      });
    socket.onerror = () => say('error', 'The connection to Gemini failed.');
    socket.onclose = (event) => {
      if (!stopped) {
        say(event.code === 1000 ? 'status' : 'error', `Gemini closed the connection (${event.code}${event.reason ? `: ${event.reason}` : ''}).`);
        stop();
      }
    };
  } catch (error) {
    say('error', error.message);
    stop();
  }
  return { stop };
}
