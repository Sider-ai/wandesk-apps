// Whole-job commands for the desktop assistant (see APP.md): process a file in
// steps, measure, generate, mix and write to a path. Times are seconds, levels
// are dB. The user's own files are only read: work happens on a copy in a new
// tab, and a file is replaced only when the caller asks for it by name.
// Options are checked strictly: an unknown name is an error listing the known ones.

import * as E from './model/edits.js';
import * as S from './model/session-edits.js';
import { AudioFile } from './model/audio-file.js';
import { Channel } from './audio/channel.js';
import { dsp } from './audio/dsp.js';
import { Session } from './model/session.js';
import { createMarker, sortMarkers } from './model/markers.js';
import { audioFileFromBlob, openFiles, rememberRecent } from './storage/files.js';
import { exportAudio } from './export/export.js';
import { FORMATS, conformOptions, formatForName, exportMarkers } from './export/formats.js';
import { getEffect, defaults, EFFECTS } from './effects/index.js';
import { renderEffect } from './effects/apply.js';
import { makeSlot } from './effects/rack.js';
import { captureNoisePrint } from './effects/defs/restoration.js';
import { levelsDb, findSilence, detectionWindow } from './effects/defs/special-silence.js';
import { measureLoudness, planMatch, applyMatch } from './analysis/loudness.js';
import { generateTones, generateNoise, NOISE_COLORS, WAVEFORMS } from './effects/generate.js';
import { channelsAtRate, linkSource } from './multitrack/insert.js';
import { renderSession } from './multitrack/render.js';
import { duckingKeyframes } from './sound-assistant/model.js';
import * as cloud from './storage/cloud.js';

// ------------------------------------------------------- checking the request

const list = (names) => [...names].join(', ');
const r2 = (n) => Math.round(n * 100) / 100;
const r3 = (n) => Math.round(n * 1000) / 1000;
const lufs = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null);

function only(value, allowed, where) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${where} must be an object with: ${list(allowed)}`);
  for (const k of Object.keys(value)) if (!allowed.includes(k)) throw new Error(`${where}: unknown option "${k}". Known: ${list(allowed)}`);
  return value;
}

function number(v, where, lo = -Infinity, hi = Infinity) {
  const n = Number(v);
  if (v === null || v === '' || typeof v === 'boolean' || !Number.isFinite(n) || n < lo || n > hi) throw new Error(`${where} must be a number${lo > -Infinity ? ` from ${lo}` : ''}${hi < Infinity ? ` to ${hi}` : ''}, got ${JSON.stringify(v)}`);
  return n;
}

/** Seconds, or "m:ss.s" / "h:mm:ss". */
function time(v, where) {
  if (typeof v === 'string' && /^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(v)) return v.split(':').reduce((a, x) => a * 60 + Number(x), 0);
  return number(v, where, 0);
}

function oneOf(v, names, where) {
  if (!names.includes(v)) throw new Error(`${where}: "${v}" is not known. Use one of: ${list(names)}`);
  return v;
}

const arr = (v, where) => {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new Error(`${where} must be an array`);
  return v;
};

const seconds = (state) => E.lengthOf(state) / state.sampleRate;

/** [from, to) in frames; both optional. A range past the end is an error, not a guess. */
function range(state, spec, where) {
  const len = seconds(state);
  const from = spec.from === undefined ? 0 : time(spec.from, `${where}.from`);
  const to = spec.to === undefined ? len : time(spec.to, `${where}.to`);
  if (to > len + 0.05) throw new Error(`${where}: "to" is ${r3(to)} s, but the audio is ${r3(len)} s long here`);
  if (to <= from) throw new Error(`${where}: "to" (${r3(to)} s) must be after "from" (${r3(from)} s)`);
  return [Math.round(from * state.sampleRate), Math.min(E.lengthOf(state), Math.round(to * state.sampleRate))];
}

// ---------------------------------------------------------------------- files

const baseName = (path) => String(path).split('/').pop();
const bare = (name) => String(name).replace(/\.[a-z0-9]{1,5}$/i, '');

function checkPath(path, where = 'path') {
  if (typeof path !== 'string' || !path.startsWith('/')) throw new Error(`${where} starts with "/", for example "/Music/voice.wav", got ${JSON.stringify(path)}`);
  return path;
}

async function readAudio(path, where) {
  checkPath(path, where);
  if (!(await cloud.exists(path))) throw new Error(`No file at ${path}`);
  return audioFileFromBlob(await cloud.readFile(path), baseName(path), { type: 'new' });
}

// --------------------------------------------------------------- measurements

/** Levels per 5 ms window, and the level that separates sound from pauses. */
async function levels(state, threshold) {
  const d = await dsp();
  const win = detectionWindow(state.sampleRate);
  const db = levelsDb(d, state.channels.map((c) => c.toArray()), win);
  const sorted = Float32Array.from(db).sort();
  const quiet = sorted[Math.floor(sorted.length * 0.05)] ?? -100;
  const loud = sorted[Math.floor(sorted.length * 0.95)] ?? -100;
  const auto = Math.max(-70, quiet + (loud - quiet) * 0.35);
  return { db, win, quiet, loud, threshold: threshold ?? auto, clear: threshold !== undefined || loud - quiet > 9 };
}

/** Silent stretches in frames, at least `min` seconds long. */
async function silences(state, { threshold, min = 0.3 }) {
  if (!E.lengthOf(state)) return { list: [], threshold: null };
  const l = await levels(state, threshold);
  if (!l.clear) return { list: [], threshold: r2(l.threshold), quiet: l.quiet, unclear: true };
  const found = findSilence(l.db, l.win, state.sampleRate, E.lengthOf(state), { silenceThreshold: l.threshold, silenceMin: min * 1000, audioThreshold: l.threshold, audioMin: 30 });
  return { list: found, threshold: r2(l.threshold), quiet: l.quiet };
}

function soundBetween(gaps, len) {
  const out = [];
  let at = 0;
  for (const [a, b] of gaps) {
    if (a > at) out.push([at, a]);
    at = b;
  }
  if (at < len) out.push([at, len]);
  return out;
}

async function measure(state) {
  const m = await measureLoudness(state);
  return { duration: r3(seconds(state)), lufs: lufs(m.integrated), truePeakDb: lufs(m.truePeakDb), rmsDb: lufs(m.rmsDb) };
}

// ---------------------------------------------------------------------- steps

function effectOf(id, values, where, presetName) {
  const def = getEffect(id);
  if (!def || def.id.startsWith('gen.')) throw new Error(`${where}: no effect "${id}". Effects: ${list([...EFFECTS.keys()].filter((k) => !k.startsWith('gen.')))}`);
  const known = def.params.map((p) => p.id);
  for (const [k, v] of Object.entries(values || {})) {
    const p = def.params.find((x) => x.id === k);
    if (!p) throw new Error(`${where}: ${id} has no setting "${k}". Settings: ${known.map((x) => describe(def.params.find((q) => q.id === x))).join('; ')}`);
    if (p.options && !p.options.some((o) => String(o.value) === String(v))) throw new Error(`${where}: ${id}.${k} must be one of ${p.options.map((o) => `${o.value} (${o.label})`).join(', ')}`);
    if (!p.options && (p.type || 'number') === 'number') number(v, `${where}: ${id}.${k}`, p.min, p.max);
  }
  const preset = presetName === undefined ? null : def.presets.find((p) => p.name === presetName);
  if (presetName !== undefined && !preset) throw new Error(`${where}: ${id} has no preset "${presetName}". Presets: ${list(def.presets.map((p) => p.name)) || 'none'}`);
  return { def, values: { ...defaults(def), ...preset?.values, ...values } };
}

function describe(p) {
  if (p.options) return `${p.id} = ${p.options.map((o) => `${o.value} ${o.label}`).join(' | ')} (${p.default})`;
  if (p.type && p.type !== 'number') return `${p.id}: ${p.type}${p.type === 'bool' ? ` (${p.default})` : ''}`;
  return `${p.id} ${p.min}..${p.max}${p.unit ? ` ${p.unit}` : ''} (${p.default})`;
}

async function runEffect(app, state, id, values, [start, end], where, { noisePrint = null, preset } = {}) {
  const e = effectOf(id, values, where, preset);
  if (e.def.needsSoundModel) throw new Error(`${where}: ${id} has to learn a sound in the window first and cannot run here`);
  if (e.def.needsNoisePrint && !noisePrint) throw new Error(`${where}: use {op: "denoise"} instead; it finds the noise by itself`);
  const doc = { noisePrint, state, sampleRate: state.sampleRate, selection: { start, end }, meta: {} };
  const r = await renderEffect({ def: e.def, values: e.values, state, start, end, doc, app });
  return E.lengthOf(r.state) === E.lengthOf(state) ? E.smoothBoundaries(state, r.state, start, end, Math.round(state.sampleRate * 0.005)) : r.state;
}

const db2gain = (db) => Math.pow(10, db / 20);

/** Another file at this state's rate and channel count. */
async function clipFor(state, path, spec, where) {
  const file = await readAudio(path, where);
  const [a, b] = range(file.state, spec, where);
  const cut = E.cropRange(file.state, a, b);
  return { channels: E.conformChannels({ channels: await channelsAtRate(cut.channels, cut.sampleRate, state.sampleRate) }, state.channels.length) };
}

/** Puts clip after the state, overlapping by `crossfade` seconds or after `gap` seconds. */
function append(state, clip, { gap = 0, crossfade = 0 }, where) {
  const rate = state.sampleRate;
  const len = E.lengthOf(state);
  const n = clip.channels[0].length;
  const over = Math.round(time(crossfade, `${where}.crossfade`) * rate);
  const space = Math.round(time(gap, `${where}.gap`) * rate);
  if (over && space) throw new Error(`${where}: give "gap" or "crossfade", not both`);
  if (over > Math.min(len, n)) throw new Error(`${where}.crossfade is longer than one of the parts`);
  if (!over) return E.insertClip(space ? E.insertSilence(state, len, space) : state, len + space, clip);
  const faded = E.fadeRange(state, len - over, len, 'out', 1);
  return E.mixPaste(faded, len - over, E.fadeRange({ ...state, markers: [], channels: clip.channels }, 0, over, 'in', 1));
}

const RANGE = ['from', 'to'];

/** Every step: allowed options and what it does. Returns the new state, or { state, ...facts to report }. */
const STEPS = {
  trim: [RANGE, (st, o, w) => E.cropRange(st, ...range(st, o, w))],
  cut: [[...RANGE, 'ranges'], (st, o, w) => {
    const all = o.ranges ? arr(o.ranges, `${w}.ranges`).map((p, i) => range(st, { from: p?.[0], to: p?.[1] }, `${w}.ranges[${i}]`)) : [range(st, o, w)];
    if (!o.ranges && o.from === undefined && o.to === undefined) throw new Error(`${w} needs from and to, or ranges: [[from, to], ...]`);
    return all.sort((a, b) => b[0] - a[0]).reduce((x, [a, b]) => E.deleteRange(x, a, b, null, { smooth: Math.round(st.sampleRate * 0.01) }), st);
  }],
  insertSilence: [['at', 'duration'], (st, o, w) => E.insertSilence(st, time(o.at ?? 0, `${w}.at`) * st.sampleRate, Math.round(time(o.duration, `${w}.duration`) * st.sampleRate))],
  trimSilence: [['threshold', 'keep'], async (st, o, w) => {
    const s = await silences(st, { threshold: o.threshold, min: 0.05 });
    if (s.unclear) throw new Error(`${w}: sound and silence are too close in level to tell apart; give threshold in dB`);
    const keep = Math.round(time(o.keep ?? 0.1, `${w}.keep`) * st.sampleRate);
    const parts = soundBetween(s.list, E.lengthOf(st));
    if (!parts.length) throw new Error(`${w}: everything is below ${s.threshold} dB`);
    const a = Math.max(0, parts[0][0] - keep);
    const b = Math.min(E.lengthOf(st), parts.at(-1)[1] + keep);
    return { state: E.cropRange(st, a, b), thresholdDb: s.threshold, removedStart: r3(a / st.sampleRate), removedEnd: r3((E.lengthOf(st) - b) / st.sampleRate) };
  }],
  tightenPauses: [['longest', 'threshold'], async (st, o, w) => {
    const longest = number(o.longest ?? 0.5, `${w}.longest`, 0.05, 60);
    const s = await silences(st, { threshold: o.threshold, min: longest });
    if (s.unclear) throw new Error(`${w}: sound and silence are too close in level to tell apart; give threshold in dB`);
    const keep = Math.round(longest * st.sampleRate);
    let next = st;
    let n = 0;
    for (const [a, b] of [...s.list].reverse()) {
      if (b - a <= keep) continue;
      const half = Math.floor(keep / 2);
      const [x, y] = a === 0 ? [0, b - half] : b === E.lengthOf(st) ? [a + half, b] : [a + half, b - (keep - half)];
      next = E.deleteRange(next, x, y, null, { smooth: Math.round(st.sampleRate * 0.01) });
      n++;
    }
    return { state: next, thresholdDb: s.threshold, pausesShortened: n, removed: r3(seconds(st) - seconds(next)) };
  }],
  denoise: [['amount', 'noise', ...RANGE], async (st, o, w, app) => {
    const amount = number(o.amount ?? 80, `${w}.amount`, 0, 100);
    const at = range(st, o, w);
    let noise = o.noise && range(st, { from: o.noise[0], to: o.noise[1] }, `${w}.noise`);
    if (!noise) {
      const s = await silences(st, { min: 0.25 });
      const best = s.list.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
      // Away from the edges of the pause, where words fade in and out. Digital silence holds no noise to learn.
      if (best && s.quiet > -90) noise = [best[0] + Math.round((best[1] - best[0]) * 0.15), best[1] - Math.round((best[1] - best[0]) * 0.15)];
    }
    if (!noise) return { state: await runEffect(app, st, 'denoise', { amount }, at, w), method: 'adaptive: no pause with only noise was found; pass noise: [from, to] for a cleaner result' };
    const print = await captureNoisePrint(await dsp(), st.channels.map((c) => c.toArray(...noise)), st.sampleRate);
    const state = await runEffect(app, st, 'noiseReduction', { reduction: amount }, at, w, { noisePrint: print });
    return { state, noiseTakenFrom: noise.map((f) => r3(f / st.sampleRate)) };
  }],
  loudness: [['target', 'peak'], async (st, o, w) => {
    const s = { target: number(o.target ?? -16, `${w}.target (LUFS)`, -60, 0), peak: number(o.peak ?? -1, `${w}.peak (dB)`, -20, 0), tolerance: 0.1, limit: true, lookMs: 12, releaseMs: 200 };
    let state = st;
    let limited = false;
    // Limiting takes some level away, so what is missing is added in further passes.
    for (let i = 0; i < 4; i++) {
      const m = await measureLoudness(state);
      if (!Number.isFinite(m.integrated)) throw new Error(`${w}: too quiet or too short to measure (loudness needs at least 0.4 s of sound)`);
      const plan = planMatch(m, s);
      if (plan.action === 'skip') break;
      limited ||= plan.action === 'limit';
      state = (await applyMatch(state, plan, s)).state;
    }
    return { state, ...(limited && { limited: true }) };
  }],
  normalize: [['peak'], async (st, o, w) => {
    const m = await measureLoudness(st);
    if (!Number.isFinite(m.peakDb)) throw new Error(`${w}: the audio is silent`);
    const gain = number(o.peak ?? -1, `${w}.peak (dB)`, -60, 0) - m.peakDb;
    return { state: E.gainRange(st, 0, E.lengthOf(st), db2gain(gain)), gainDb: r2(gain) };
  }],
  gain: [['db', ...RANGE], (st, o, w) => E.gainRange(st, ...range(st, o, w), db2gain(number(o.db, `${w}.db`, -96, 48)))],
  fadeIn: [['duration', 'shape'], (st, o, w) => E.fadeRange(st, 0, fadeLength(st, o, w), 'in', shape(o, w))],
  fadeOut: [['duration', 'shape'], (st, o, w) => E.fadeRange(st, E.lengthOf(st) - fadeLength(st, o, w), E.lengthOf(st), 'out', shape(o, w))],
  speed: [['factor', 'keepPitch', 'voice', ...RANGE], (st, o, w, app) => runEffect(app, st, 'stretchPitch', { algorithm: o.keepPitch === false ? 2 : o.voice ? 1 : 0, stretch: 100 / number(o.factor, `${w}.factor (2 = twice as fast)`, 0.1, 10) }, range(st, o, w), w)],
  pitch: [['semitones', 'voice', ...RANGE], (st, o, w, app) => {
    const n = number(o.semitones, `${w}.semitones`, -36, 36);
    const whole = Math.trunc(n);
    return runEffect(app, st, 'stretchPitch', { algorithm: o.voice ? 1 : 0, semitones: whole, cents: Math.round((n - whole) * 100), formants: Boolean(o.voice) }, range(st, o, w), w);
  }],
  effect: [['effect', 'preset', 'values', ...RANGE], (st, o, w, app) => runEffect(app, st, o.effect, o.values, range(st, o, w), w, { preset: o.preset })],
  mute: [RANGE, (st, o, w) => E.silenceRange(st, ...range(st, o, w))],
  reverse: [RANGE, (st, o, w) => E.reverseRange(st, ...range(st, o, w))],
  mono: [[], (st) => E.convertChannels(st, 1)],
  stereo: [[], (st) => E.convertChannels(st, 2)],
  append: [['file', 'gap', 'crossfade', ...RANGE], async (st, o, w) => append(st, await clipFor(st, o.file, o, `${w}.file`), o, w)],
  mix: [['file', 'at', 'db', 'fadeIn', 'fadeOut', 'loop', ...RANGE], async (st, o, w) => {
    const clip = await clipFor(st, o.file, o, `${w}.file`);
    const at = Math.round(time(o.at ?? 0, `${w}.at`) * st.sampleRate);
    let x = { ...st, markers: [], channels: clip.channels };
    if (o.loop) {
      const need = E.lengthOf(st) - at;
      if (need <= 0) throw new Error(`${w}: "at" is past the end`);
      while (E.lengthOf(x) < need) x = E.insertClip(x, E.lengthOf(x), clip);
      x = E.cropRange(x, 0, need);
    }
    if (o.fadeIn) x = STEPS.fadeIn[1](x, { duration: o.fadeIn }, w);
    if (o.fadeOut) x = STEPS.fadeOut[1](x, { duration: o.fadeOut }, w);
    return E.mixPaste(st, at, x, { pasted: db2gain(number(o.db ?? 0, `${w}.db`, -96, 48)) });
  }],
  marker: [['at', 'name', 'duration'], (st, o, w) => ({ ...st, markers: sortMarkers([...(st.markers || []), createMarker({ start: time(o.at, `${w}.at`) * st.sampleRate, duration: time(o.duration ?? 0, `${w}.duration`) * st.sampleRate, name: String(o.name ?? 'Marker') })]) })],
};

function fadeLength(st, o, w) {
  const d = time(o.duration, `${w}.duration`);
  if (d > seconds(st)) throw new Error(`${w}: the fade is longer than the audio (${r3(seconds(st))} s)`);
  return Math.round(d * st.sampleRate);
}

const shape = (o, w) => ({ linear: 0, smooth: 2, log: 0.5, exp: -0.5 })[oneOf(o.shape ?? 'linear', ['linear', 'smooth', 'log', 'exp'], `${w}.shape`)];

async function runSteps(app, state, steps, where) {
  const done = [];
  for (const [i, step] of arr(steps, where).entries()) {
    const w = `${where}[${i}]`;
    if (!step || typeof step !== 'object') throw new Error(`${w} must be an object like {op: "fadeIn", duration: 1}`);
    const { op, ...options } = step;
    oneOf(op, Object.keys(STEPS), `${w}.op`);
    only(options, STEPS[op][0], `${w} (${op})`);
    const r = await STEPS[op][1](state, options, `${w} (${op})`, app);
    const { state: next, ...facts } = r.state ? r : { state: r };
    state = next;
    if (!E.lengthOf(state)) throw new Error(`${w} (${op}) leaves no audio`);
    done.push({ op, duration: r3(seconds(state)), ...facts });
  }
  return { state, done };
}

// ------------------------------------------------------------------- commands

export function createAssistant(app) {
  /** Files this session made or was told to replace: edits may go on being saved into them. */
  const ours = new Set();
  const isOwn = (doc) => doc.source?.type !== 'wandesk' || ours.has(doc.source.path) || doc.source.path?.startsWith(`${cloud.sdk()?.fs.appData}/`);

  /**
   * The app saves an open file into itself about a second after every edit. After a command
   * changed a file of the user's, the tab becomes a copy, so the file stays as it was.
   */
  function protect(doc) {
    if (!doc || isOwn(doc)) return null;
    const { path } = doc.source;
    doc.source = { type: 'new' };
    doc.rename(app.uniqueName(`${bare(doc.name)} edited`, doc.kind === 'session' ? '.asesx' : '.wav'));
    return `${path} is unchanged: this tab is now the copy "${doc.name}". Write it with ${doc.kind === 'session' ? 'mix.edit {save: "/Music/name.asesx"}' : 'audio.export {path}'}`;
  }

  /** Only a new file, one the caller agreed to replace, or `original`: the file being edited, which the user asked to replace. */
  async function writable(path, { overwrite }, original = null) {
    checkPath(path);
    if (!(await cloud.exists(path))) return;
    const open = app.documents.find((d) => d.source?.type === 'wandesk' && d.source.path === path) || inputs.has(path);
    if (path === original) return;
    if (open && !ours.has(path)) throw new Error(`${path} is a source file of this work and will not be replaced. Choose another name. Only if the user asked to change that very file: audio.process {file, steps, replaceOriginal: true}`);
    if (!overwrite) throw new Error(`${path} already exists. Choose another name, or pass overwrite: true if it may be replaced`);
  }
  /** Files read as input by these commands. */
  const inputs = new Set();
  const input = async (path, where) => {
    const doc = await readAudio(path, where);
    inputs.add(path);
    return doc;
  };

  /** A tab showing the replaced file would save its old content back over the new one: it lets go of the file. */
  async function release(path, except) {
    for (const d of app.documents) if (d !== except && d.source?.type === 'wandesk' && d.source.path === path) {
      clearTimeout(d.syncTimer);
      await d.writing;
      d.source = { type: 'new' };
      d.markSaved(d.state);
    }
  }

  const EXPORT = ['path', 'bitrate', 'sampleRate', 'channels', 'bitDepth', 'from', 'to', 'overwrite'];

  function formatOf(path) {
    const id = /\.ogg$/i.test(path) ? 'opus' : formatForName(path);
    if (!id || /\.(mp4|aac)$/i.test(path)) throw new Error(`Unknown format in "${path}". Use one of: ${list(FORMATS.map((f) => `.${f.ext}`))}, .ogg`);
    return id;
  }

  async function write(state, spec, original = null) {
    only(spec, EXPORT, 'export');
    const id = formatOf(checkPath(spec.path));
    const [start, end] = range(state, spec, 'export');
    const f = FORMATS.find((x) => x.id === id);
    if (spec.bitrate !== undefined && !f.settings.some((s) => s.id === 'bitrate')) throw new Error(`.${f.ext} has no bitrate; use bitDepth: ${list(f.bitDepths)}`);
    const { options, notes } = conformOptions(id, {
      format: id,
      sampleRate: spec.sampleRate === undefined ? state.sampleRate : number(spec.sampleRate, 'sampleRate', 8000, 192000),
      channels: spec.channels === undefined ? state.channels.length : number(spec.channels, 'channels', 1, 8),
      bitDepth: f.bitDepths ? Number(spec.bitDepth === undefined ? 24 : oneOf(Number(spec.bitDepth), f.bitDepths, 'bitDepth')) : undefined,
      settings: spec.bitrate === undefined ? {} : { bitrate: number(spec.bitrate, 'bitrate (kbps)', 8, 512) },
      markers: true,
      meta: true,
    });
    await writable(spec.path, spec, original);
    let blob;
    try {
      blob = await exportAudio({ channels: state.channels, sampleRate: state.sampleRate, start, end, markers: state.markers || [], meta: state.meta || {} }, options);
    } catch (err) {
      if (id === 'm4a' || id === 'opus') throw new Error(`This computer cannot write .${f.ext} (${err.message}). Use .mp3, .wav or .flac`);
      throw err;
    }
    await release(spec.path);
    const item = await cloud.writeFile(spec.path, blob, { overwrite: Boolean(spec.overwrite || spec.path === original) });
    ours.add(spec.path);
    rememberRecent(app, { name: baseName(spec.path), path: spec.path });
    return {
      item, options,
      report: {
        path: item?.path || spec.path, format: f.label.replace(/ \(.*/, ''), bytes: blob.size, duration: r3((end - start) / state.sampleRate),
        sampleRate: options.sampleRate, channels: options.channels, ...(options.bitDepth ? { bitDepth: options.bitDepth } : { bitrate: options.settings.bitrate }),
        ...(state.markers?.length && f.markers && { markers: exportMarkers(state.markers, start, end, 1, 1).length }), ...(notes.length && { notes }),
      },
    };
  }

  /** The tab now stands for the file just written, as after Save As. */
  function associate(doc, w, state = doc.state) {
    doc.source = { type: 'wandesk', path: w.report.path, uid: w.item?.uid };
    doc.info = { ...doc.info, format: w.options.format, ...(w.options.bitDepth && { bitDepth: w.options.bitDepth }), exportOptions: { ...w.options, from: { sampleRate: doc.sampleRate, channels: doc.channelCount } }, size: w.report.bytes };
    if (doc.name !== baseName(w.report.path)) doc.rename(baseName(w.report.path));
    doc.markSaved(state);
  }

  const active = (what) => {
    const doc = app.active;
    if (!doc) throw new Error(`Nothing is open. Pass file: "/Music/name.wav" to ${what}`);
    return doc;
  };

  /** The sound of a tab: an audio file as it is, a session mixed down. */
  async function soundOf(doc) {
    if (doc.kind === 'audio') return doc.state;
    if (!doc.length) throw new Error('The session is empty');
    const data = await renderSession(app, doc, { start: 0, end: doc.length });
    return { sampleRate: doc.sampleRate, channels: data.map((d) => Channel.fromSamples(d)), markers: doc.state.markers || [], meta: {} };
  }

  async function process(spec) {
    only(spec, ['file', 'files', 'gap', 'crossfade', 'steps', 'export', 'name', 'replaceOriginal'], 'audio.process');
    if (spec.file && spec.files) throw new Error('Give "file" or "files", not both');
    // Everything that can be wrong with the target is found before the work.
    const outputs = spec.export === undefined ? [] : [].concat(spec.export).map((e) => ({ ...(typeof e === 'string' ? { path: e } : e) }));
    let base;
    let doc = null;
    let name;
    if (spec.files) {
      const parts = arr(spec.files, 'files').map((f, i) => (typeof f === 'string' ? { file: f } : only(f, ['file', ...RANGE, 'gap', 'crossfade'], `files[${i}]`)));
      if (!parts.length) throw new Error('files is empty');
      for (const [i, p] of parts.entries()) {
        const w = `files[${i}]`;
        if (!base) {
          base = await input(p.file, `${w}.file`);
          name = `${bare(base.name)} joined`;
          // Room for stereo parts after a mono one.
          base = E.cropRange(base.state, ...range(base.state, p, w));
          for (const q of parts.slice(1)) if (base.channels.length < 2 && (await input(q.file, 'file')).channelCount > 1) base = E.convertChannels(base, 2);
        } else {
          inputs.add(p.file);
          base = append(base, await clipFor(base, p.file, p, w), { gap: p.gap ?? spec.gap, crossfade: p.crossfade ?? spec.crossfade }, w);
        }
      }
    } else if (spec.file) {
      const f = await input(spec.file, 'file');
      base = f.state;
      name = bare(f.name);
    } else {
      doc = active('audio.process');
      if (doc.kind !== 'audio') throw new Error('The open tab is a multitrack session: use mix.edit, or audio.export to mix it down first');
      base = doc.state;
      name = bare(doc.name);
    }
    const original = spec.replaceOriginal ? spec.file || doc?.source?.path : null;
    if (spec.replaceOriginal) {
      if (!original) throw new Error('replaceOriginal works on one file: pass file, or open it');
      if (outputs.length) throw new Error('replaceOriginal writes the result into the file itself; leave out export');
      outputs.push({ path: original });
    }
    for (const o of outputs) {
      formatOf(checkPath(o.path, 'export path'));
      await writable(o.path, o, original);
    }
    const before = await measure(base);
    const { state, done } = await runSteps(app, base, spec.steps, 'steps');
    const after = await measure(state);
    const written = [];
    for (const o of outputs) written.push(await write(state, o, original));
    // Into the open tab when it is the assistant's own (undo takes it back), else a new tab.
    const label = 'Assistant edit';
    if (doc && (isOwn(doc) || spec.replaceOriginal)) doc.apply(label, state);
    else {
      doc = new AudioFile({ name: app.uniqueName(spec.name || (spec.files ? name : `${name} edited`), '.wav'), sampleRate: base.sampleRate, channels: base.channels, markers: base.markers || [], meta: base.meta || {}, info: { bitDepth: 24, format: 'wav' } });
      app.addDocument(doc);
      doc.apply(label, state);
    }
    if (written.length) associate(doc, written[0], state);
    doc.setView(0, doc.length);
    return { tab: doc.name, before, steps: done, after, ...(written.length ? { exported: written.map((w) => w.report) } : { note: 'Not written to a file of the user yet: audio.export {path}' }) };
  }

  async function analyze(spec) {
    only(spec, ['file', 'threshold', 'minSilence'], 'audio.analyze');
    const doc = spec.file ? await readAudio(spec.file, 'file') : active('audio.analyze');
    const state = await soundOf(doc);
    const m = await measure(state);
    const rate = state.sampleRate;
    const s = await silences(state, { threshold: spec.threshold, min: number(spec.minSilence ?? 0.3, 'minSilence', 0.02, 60) });
    const pairs = (l) => l.slice(0, 60).map(([a, b]) => [r3(a / rate), r3(b / rate)]);
    const all = state.channels.map((c) => c.toArray());
    const step = Math.max(1, Math.ceil(m.duration / 60));
    const rms = [];
    for (let at = 0; at < all[0].length; at += rate * step) {
      let sum = 0;
      const end = Math.min(all[0].length, at + rate * step);
      for (const c of all) for (let i = at; i < end; i++) sum += c[i] * c[i];
      const v = Math.sqrt(sum / ((end - at) * all.length));
      rms.push(v > 1e-5 ? r2(20 * Math.log10(v)) : null);
    }
    return {
      name: doc.name, ...m, sampleRate: rate, channels: state.channels.length, ...(doc.info?.format && doc.kind === 'audio' && { format: doc.info.format, bitDepth: doc.info.bitDepth }),
      quietestDb: s.quiet === undefined ? null : r2(s.quiet), silenceBelowDb: s.threshold, silence: pairs(s.list), sound: pairs(soundBetween(s.list, all[0].length)),
      ...(s.unclear && { note: 'No clear pauses: sound and background are close in level. Pass threshold (dB) to look for quieter parts' }),
      secondsPerValue: step, rmsDbOverTime: rms,
      ...(state.markers?.length && { markers: state.markers.map((x) => ({ at: r3(x.start / rate), ...(x.duration && { duration: r3(x.duration / rate) }), name: x.name })) }),
    };
  }

  function frequency(v, where) {
    if (typeof v === 'number') return number(v, where, 1, 24000);
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(String(v));
    if (!m) throw new Error(`${where} must be Hz or a note like "A4", "C#5", "Eb3", got ${JSON.stringify(v)}`);
    const n = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
    return 440 * 2 ** ((n - 69) / 12);
  }

  async function generate(spec) {
    only(spec, ['name', 'sampleRate', 'channels', 'parts', 'repeat', 'steps', 'export'], 'audio.generate');
    const rate = number(spec.sampleRate ?? 48000, 'sampleRate', 8000, 192000);
    const count = number(spec.channels ?? 2, 'channels', 1, 2);
    const outputs = spec.export === undefined ? [] : [].concat(spec.export).map((e) => (typeof e === 'string' ? { path: e } : e));
    for (const o of outputs) await writable(checkPath(o.path, 'export path'), o);
    const made = arr(spec.parts, 'parts').map((p, i) => {
      const w = `parts[${i}]`;
      const kinds = ['tone', 'noise', 'silence'].filter((k) => p?.[k] !== undefined);
      if (kinds.length !== 1) throw new Error(`${w} needs exactly one of: tone (Hz, note or a list for a chord), noise (${list(NOISE_COLORS.map((c) => c.value))}), silence (seconds)`);
      only(p, { tone: ['tone', 'to', 'duration', 'db', 'waveform', 'fade'], noise: ['noise', 'duration', 'db', 'fade'], silence: ['silence'] }[kinds[0]], w);
      const frames = Math.round(time(kinds[0] === 'silence' ? p.silence : p.duration, `${w}.${kinds[0] === 'silence' ? 'silence' : 'duration'}`) * rate);
      if (!frames) throw new Error(`${w} has no length`);
      if (kinds[0] === 'silence') return Array.from({ length: count }, () => new Float32Array(frames));
      const volumeDb = number(p.db ?? -12, `${w}.db (peak)`, -96, 0);
      let x;
      if (kinds[0] === 'noise') x = generateNoise({ frames, channels: count, rate, color: oneOf(p.noise, NOISE_COLORS.map((c) => c.value), `${w}.noise`), volumeDb, seed: 12345 + i });
      else {
        const hz = [].concat(p.tone).map((v) => frequency(v, `${w}.tone`));
        const one = generateTones({ rate, frames, base: hz[0], components: hz.map(() => 1), multipliers: hz.map((f) => f / hz[0]), waveform: oneOf(p.waveform ?? 'sine', WAVEFORMS.map((v) => v.value), `${w}.waveform`), volumeDb, sweep: p.to === undefined ? null : { base: frequency(p.to, `${w}.to`), curve: 'log' } });
        x = Array.from({ length: count }, () => one.slice());
      }
      // Without a short ramp every start and stop clicks.
      const n = Math.min(Math.floor(frames / 2), Math.round(time(p.fade ?? 0.01, `${w}.fade`) * rate));
      for (const c of x) for (let k = 0; k < n; k++) { c[k] *= k / n; c[frames - 1 - k] *= k / n; }
      return x;
    });
    if (!made.length) throw new Error('parts is empty, e.g. parts: [{tone: 440, duration: 1}]');
    const times = number(spec.repeat ?? 1, 'repeat', 1, 1000);
    const one = Array.from({ length: count }, (_, c) => made.reduce((ch, p) => ch.concat(Channel.fromSamples(p[c])), Channel.empty()));
    const channels = one.map((c) => Array.from({ length: Math.round(times) }, () => c).reduce((a, b) => a.concat(b), Channel.empty()));
    const blank = { sampleRate: rate, channels, markers: [], meta: {} };
    const { state, done } = await runSteps(app, blank, spec.steps, 'steps');
    const written = [];
    for (const o of outputs) written.push(await write(state, o));
    const doc = new AudioFile({ name: app.uniqueName(spec.name || 'Generated', '.wav'), sampleRate: rate, channels: Array.from({ length: count }, () => Channel.empty()), info: { bitDepth: 24, format: 'wav' } });
    app.addDocument(doc);
    doc.apply('Generate', state);
    if (written.length) associate(doc, written[0], state);
    doc.setView(0, doc.length);
    return { tab: doc.name, ...(await measure(state)), ...(done.length && { steps: done }), ...(written.length && { exported: written.map((w) => w.report) }) };
  }

  async function exportTo(spec) {
    only(spec, [...EXPORT, 'file', 'parts', 'loudness'], 'audio.export');
    const doc = spec.file ? await input(spec.file, 'file') : active('audio.export');
    let state = await soundOf(doc);
    const { file, parts, loudness, ...rest } = spec;
    void file;
    if (loudness !== undefined) state = (await runSteps(app, state, [{ op: 'loudness', target: loudness }], 'loudness')).state;
    if (parts) {
      if (rest.path) throw new Error('With "parts" each part has its own path; leave out the outer path');
      const all = arr(parts, 'parts').map((p, i) => ({ ...rest, ...only(p, ['path', ...RANGE], `parts[${i}]`) }));
      for (const p of all) { formatOf(checkPath(p.path, 'parts path')); range(state, p, `parts ${p.path}`); await writable(p.path, p); }
      const out = [];
      for (const p of all) out.push((await write(state, p)).report);
      return { exported: out };
    }
    const w = await write(state, rest);
    if (doc.kind === 'audio' && app.documents.includes(doc) && isOwn(doc) && rest.from === undefined && rest.to === undefined && loudness === undefined) associate(doc, w);
    const m = await measure(state);
    return { ...w.report, lufs: m.lufs, truePeakDb: m.truePeakDb };
  }

  async function open({ path }) {
    checkPath(path);
    if (!(await cloud.exists(path))) throw new Error(`No file at ${path}`);
    const [doc] = await openFiles(app, [{ name: baseName(path), path }]);
    if (!doc) throw new Error(`${path} could not be opened as audio or a session`);
    if (doc.kind === 'session') return readMix();
    return { tab: doc.name, path, ...(await measure(doc.state)), sampleRate: doc.sampleRate, channels: doc.channelCount };
  }

  // ---------------------------------------------------------------- multitrack

  const CLIP = ['file', 'at', ...RANGE, 'duration', 'db', 'fadeIn', 'fadeOut', 'loop', 'name'];
  const TRACK = ['name', 'db', 'pan', 'mute', 'fx', 'clips', 'duck'];

  const session = () => {
    const doc = app.active;
    if (doc?.kind !== 'session') throw new Error('No multitrack session is open. Make one with mix.build, or open one with audio.open {path: "/Music/name.asesx"}');
    return doc;
  };

  const fxSlots = (fx, where) => arr(fx, where).map((f, i) => {
    only(f, ['effect', 'preset', 'values'], `${where}[${i}]`);
    const { def, values } = effectOf(f.effect, f.values, `${where}[${i}]`, f.preset);
    if (!def.realtime) throw new Error(`${where}[${i}]: ${def.id} works only as an audio.process step, not on a track`);
    return makeSlot(def.id, values);
  });

  /** Tracks and clips a spec describes, with media linked into the session. */
  async function makeTracks(doc, specs, first) {
    const rate = doc.sampleRate;
    const files = new Map();
    const out = [];
    for (const [i, t] of specs.entries()) {
      const w = `tracks[${i}]`;
      only(t, TRACK, w);
      const track = S.createTrack({ name: String(t.name ?? `Track ${first + i + 1}`), color: S.TRACK_COLORS[(first + i) % S.TRACK_COLORS.length], volume: number(t.db ?? 0, `${w}.db`, -96, 15), pan: number(t.pan ?? 0, `${w}.pan`, -100, 100), mute: Boolean(t.mute), fx: fxSlots(t.fx, `${w}.fx`) });
      const clips = [];
      let next = 0;
      for (const [k, c] of arr(t.clips, `${w}.clips`).entries()) {
        const cw = `${w}.clips[${k}]`;
        only(c, CLIP, cw);
        if (!files.has(c.file)) {
          const f = app.documents.find((d) => d.kind === 'audio' && d.mixPath === c.file && !d.dirty) || Object.assign(await input(c.file, `${cw}.file`), { mixPath: c.file });
          if (!app.documents.includes(f)) app.addDocument(f, { activate: false });
          files.set(c.file, { doc: f, id: await linkSource(doc, f) });
        }
        const { doc: f, id } = files.get(c.file);
        const total = doc.sourceLength(id);
        const [a, b] = range({ sampleRate: rate, channels: [{ length: total }] }, c, cw);
        const start = c.at === undefined ? next : Math.round(time(c.at, `${cw}.at`) * rate);
        const clip = S.createClip({ trackId: track.id, sourceId: id, name: String(c.name ?? f.name), start, offset: a, length: b - a, gain: number(c.db ?? 0, `${cw}.db`, -96, 24) });
        if (c.duration !== undefined) {
          const n = Math.round(time(c.duration, `${cw}.duration`) * rate);
          if (n > b - a && !c.loop) throw new Error(`${cw}: ${f.name} has ${r3((b - a) / rate)} s here, not ${r3(n / rate)} s. Add loop: true to repeat it`);
          clip.length = n;
        }
        if (c.loop && (a > 0 || b < total)) throw new Error(`${cw}: loop repeats a whole file; cut it first with audio.process {file, steps: [{op: "trim", from, to}], export}`);
        clip.loop = Boolean(c.loop);
        clip.toEnd = Boolean(c.loop) && c.duration === undefined;
        for (const key of ['fadeIn', 'fadeOut']) if (c[key] !== undefined) clip[key] = { length: Math.round(time(c[key], `${cw}.${key}`) * rate), curve: 0 };
        next = start + clip.length;
        clips.push(clip);
      }
      out.push({ track, clips, duck: t.duck, where: w });
    }
    return out;
  }

  /** Loops without a length run to the end of everything else. */
  function fitLoops(clips, others, rate) {
    const end = Math.max(0, ...others.map(S.clipEnd), ...clips.filter((c) => !c.toEnd).map(S.clipEnd));
    for (const c of clips) {
      if (c.toEnd) {
        if (end <= c.start) throw new Error(`"${c.name}": loop has nothing to run under; give duration`);
        c.length = end - c.start;
      }
      delete c.toEnd;
      if (c.fadeIn.length + c.fadeOut.length > c.length) throw new Error(`"${c.name}": the fades are longer than the clip (${r3(c.length / rate)} s)`);
    }
  }

  async function duck(doc, state, track, spec, where) {
    const o = spec === true ? {} : only(spec, ['under', 'by', 'fade'], `${where}.duck`);
    const names = o.under === undefined ? null : [].concat(o.under);
    for (const n of names || []) if (!state.tracks.some((t) => t.name === n)) throw new Error(`${where}.duck.under: no track "${n}". Tracks: ${list(state.tracks.map((t) => t.name))}`);
    const over = state.tracks.filter((t) => t.id !== track.id && !t.mute && (names ? names.includes(t.name) : !state.clips.some((c) => c.trackId === t.id && (c.loop || c.volumeEnv.length)))).map((t) => t.id);
    const rate = doc.sampleRate;
    const sections = new Map();
    const triggers = [];
    for (const c of state.clips.filter((x) => over.includes(x.trackId) && !x.mute)) {
      const src = doc.pool.get(c.sourceId);
      if (!sections.has(c.sourceId)) {
        const s = await silences({ sampleRate: rate, channels: src.channels }, { min: 0.3 });
        sections.set(c.sourceId, soundBetween(s.list, src.channels[0].length));
      }
      for (const [a, b] of sections.get(c.sourceId)) {
        const [x, y] = [Math.max(a, c.offset), Math.min(b, c.offset + c.length)];
        if (y > x) triggers.push([x - c.offset + c.start, y - c.offset + c.start]);
      }
    }
    const by = -Math.abs(number(o.by ?? -12, `${where}.duck.by (dB)`, -60, 60));
    const fade = time(o.fade ?? 0.4, `${where}.duck.fade`) * 1000;
    return { ...state, clips: state.clips.map((c) => (c.trackId === track.id ? { ...c, volumeEnv: duckingKeyframes({ clip: c, triggers, sensitivity: 4, reduce: by, fade, rate }) } : c)) };
  }

  function readMix() {
    const doc = session();
    const { state } = doc;
    const t = (f) => r3(f / state.sampleRate);
    return {
      tab: doc.name, ...(doc.source?.path && { path: doc.source.path }), duration: r3(doc.duration), sampleRate: state.sampleRate,
      tracks: state.tracks.map((k) => ({
        name: k.name, db: k.volume, ...(k.pan && { pan: k.pan }), ...(k.mute && { mute: true }), ...(k.fx.some(Boolean) && { fx: k.fx.filter(Boolean).map((x) => x.effect) }),
        clips: state.clips.filter((c) => c.trackId === k.id).sort((a, b) => a.start - b.start).map((c) => ({
          id: c.id, name: c.name, at: t(c.start), end: t(S.clipEnd(c)), from: t(c.offset), duration: t(c.length), ...(c.gain && { db: c.gain }), ...(c.loop && { loop: true }), ...(c.mute && { mute: true }),
          ...(c.fadeIn.length && { fadeIn: t(c.fadeIn.length) }), ...(c.fadeOut.length && { fadeOut: t(c.fadeOut.length) }), ...(c.volumeEnv.length && { level: c.volumeEnv.map((p) => [t(p.t), p.v]) }),
          ...(doc.pool.get(c.sourceId)?.offline && { missingFile: true }),
        })),
      })),
    };
  }

  const FINISH = ['save', 'export', 'loudness', 'overwrite'];

  /**
   * Puts the session at the path it is to be saved to. Before the change, as the app
   * saves every change by itself and would write it into the old file.
   */
  async function moveTo(doc, path, { overwrite } = {}) {
    if (path === undefined) return;
    if (!/\.asesx$/i.test(checkPath(path, 'save'))) throw new Error('save is the session file, ending in .asesx; use export for the finished sound');
    if (doc.source?.path === path && ours.has(path)) return;
    if (!overwrite && (await cloud.exists(path))) throw new Error(`${path} already exists. Choose another name, or pass overwrite: true if it may be replaced`);
    if (doc.source?.path) {
      await doc.writing;
      if (doc.dirty) await app.syncDocument(doc);
    }
    await release(path, doc);
    ours.add(path);
    doc.source = { type: 'wandesk', path };
    doc.rename(baseName(path));
  }

  async function finish(doc, spec) {
    const out = {};
    if (spec.save) {
      // The app may be saving it already; that save is the one waited for.
      if (!(await app.syncDocument(doc)) || (doc.dirty && !(await app.syncDocument(doc)))) throw new Error(`${spec.save} could not be saved`);
      out.saved = spec.save;
    }
    let state = await soundOf(doc);
    if (spec.loudness !== undefined) state = (await runSteps(app, state, [{ op: 'loudness', target: spec.loudness }], 'loudness')).state;
    const { lufs: l, truePeakDb } = await measure(state);
    Object.assign(out, { lufs: l, truePeakDb, ...(truePeakDb > 0 && { warning: 'The mix clips. Lower the tracks, or pass loudness: -16 (or another LUFS target) to export it within limits' }) });
    if (spec.export) {
      out.exported = [];
      for (const e of [].concat(spec.export)) out.exported.push((await write(state, { overwrite: spec.overwrite, ...(typeof e === 'string' ? { path: e } : e) })).report);
    }
    return out;
  }

  async function checkTargets(spec) {
    for (const e of [].concat(spec.export ?? [])) {
      const o = { overwrite: spec.overwrite, ...(typeof e === 'string' ? { path: e } : e) };
      formatOf(checkPath(o.path, 'export path'));
      await writable(o.path, o);
    }
  }

  async function buildMix(spec) {
    only(spec, ['name', 'sampleRate', 'tracks', 'markers', ...FINISH], 'mix.build');
    if (!spec.tracks?.length) throw new Error('mix.build needs tracks: [{name, clips: [{file, at}]}]');
    await checkTargets(spec);
    if (spec.save && !spec.overwrite && (await cloud.exists(checkPath(spec.save, 'save')))) throw new Error(`${spec.save} already exists. Choose another name, or pass overwrite: true if it may be replaced`);
    const doc = new Session({ name: app.uniqueName(bare(spec.name || (spec.save ? baseName(spec.save) : 'Mix')), '.asesx'), sampleRate: number(spec.sampleRate ?? 48000, 'sampleRate', 8000, 192000), tracks: 0 });
    const made = await makeTracks(doc, arr(spec.tracks, 'tracks'), 0);
    fitLoops(made.flatMap((m) => m.clips), [], doc.sampleRate);
    let state = { ...doc.state, tracks: made.map((m) => m.track), clips: made.flatMap((m) => m.clips) };
    for (const m of made) if (m.duck) state = await duck(doc, state, m.track, m.duck, m.where);
    state = { ...state, markers: arr(spec.markers, 'markers').map((m, i) => createMarker({ start: time(only(m, ['at', 'name'], `markers[${i}]`).at, `markers[${i}].at`) * doc.sampleRate, name: String(m.name ?? 'Marker') })) };
    await moveTo(doc, spec.save, spec);
    app.addDocument(doc);
    doc.apply('Build mix', state);
    doc.setView(0, doc.length);
    return { ...(await finish(doc, spec)), ...readMix() };
  }

  async function editMix(spec) {
    only(spec, ['set', 'setTracks', 'addTracks', 'remove', 'removeTracks', ...FINISH], 'mix.edit');
    const doc = session();
    const rate = doc.sampleRate;
    await checkTargets(spec);
    let { state } = doc;
    const trackOf = (name, where) => {
      const found = state.tracks.filter((t) => t.name === name || t.id === name);
      if (found.length !== 1) throw new Error(`${where}: ${found.length ? 'several tracks are' : 'no track is'} called "${name}". Tracks: ${list(state.tracks.map((t) => t.name))}`);
      return found[0];
    };
    for (const [i, id] of arr(spec.remove, 'remove').entries()) {
      if (!S.findClip(state, id)) throw new Error(`remove[${i}]: no clip "${id}". mix.read lists the clip ids`);
      state = S.removeClips(state, [id]);
    }
    for (const [i, name] of arr(spec.removeTracks, 'removeTracks').entries()) state = S.removeTracks(state, [trackOf(name, `removeTracks[${i}]`).id]);
    for (const [i, c] of arr(spec.set, 'set').entries()) {
      const w = `set[${i}]`;
      only(c, ['clip', 'at', ...RANGE, 'duration', 'db', 'fadeIn', 'fadeOut', 'mute', 'name'], w);
      const old = S.findClip(state, c.clip);
      if (!old) throw new Error(`${w}: no clip "${c.clip}". mix.read lists the clip ids`);
      const p = {};
      if (c.at !== undefined) p.start = Math.round(time(c.at, `${w}.at`) * rate);
      if (c.db !== undefined) p.gain = number(c.db, `${w}.db`, -96, 24);
      if (c.mute !== undefined) p.mute = Boolean(c.mute);
      if (c.name !== undefined) p.name = String(c.name);
      if (c.from !== undefined || c.to !== undefined) {
        const total = doc.sourceLength(old.sourceId);
        const [a, b] = range({ sampleRate: rate, channels: [{ length: total }] }, { from: c.from ?? old.offset / rate, to: c.to ?? Math.min(total, old.offset + old.length) / rate }, w);
        p.offset = a;
        p.length = b - a;
      }
      if (c.duration !== undefined) {
        p.length = Math.round(time(c.duration, `${w}.duration`) * rate);
        const room = doc.sourceLength(old.sourceId) - (p.offset ?? old.offset);
        if (!old.loop && p.length > room) throw new Error(`${w}: only ${r3(room / rate)} s of the file are left there`);
      }
      for (const key of ['fadeIn', 'fadeOut']) if (c[key] !== undefined) p[key] = { ...old[key], length: Math.round(time(c[key], `${w}.${key}`) * rate) };
      state = S.updateClips(state, [old.id], p);
    }
    const added = await makeTracks(doc, arr(spec.addTracks, 'addTracks'), state.tracks.length);
    fitLoops(added.flatMap((m) => m.clips), state.clips, rate);
    state = { ...state, tracks: [...state.tracks, ...added.map((m) => m.track)], clips: [...state.clips, ...added.flatMap((m) => m.clips)] };
    const ducks = added.filter((m) => m.duck).map((m) => [m.track, m.duck, m.where]);
    for (const [i, t] of arr(spec.setTracks, 'setTracks').entries()) {
      const w = `setTracks[${i}]`;
      only(t, ['track', 'name', 'db', 'pan', 'mute', 'fx', 'duck'], w);
      const { id } = trackOf(t.track, w);
      const p = {};
      if (t.name !== undefined) p.name = String(t.name);
      if (t.db !== undefined) p.volume = number(t.db, `${w}.db`, -96, 15);
      if (t.pan !== undefined) p.pan = number(t.pan, `${w}.pan`, -100, 100);
      if (t.mute !== undefined) p.mute = Boolean(t.mute);
      if (t.fx !== undefined) p.fx = fxSlots(t.fx, `${w}.fx`);
      state = S.updateTrack(state, id, p);
      if (t.duck) ducks.push([{ id }, t.duck, w]);
      else if (t.duck === false) state = { ...state, clips: state.clips.map((c) => (c.trackId === id ? { ...c, volumeEnv: [] } : c)) };
    }
    for (const [track, d, w] of ducks) state = await duck(doc, state, track, d, w);
    await moveTo(doc, spec.save, spec);
    doc.apply('Edit mix', state);
    const note = spec.save ? null : protect(doc);
    return { ...(note && { note }), ...(await finish(doc, spec)), ...readMix() };
  }

  return { process, analyze, generate, exportTo, open, buildMix, readMix, editMix, protect, effectOf, describe };
}
