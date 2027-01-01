/**
 * Whole-job commands for the desktop assistant (see APP.md): describe a video
 * in one call, change it, look at it, and write it to a path. Times are
 * seconds, volumes percent; every command answers with what is on the
 * timeline so the caller can check its own work. Options are checked
 * strictly: a name that is not known is an error that lists the known ones.
 */
import { h } from './lib/dom.js';
import { US } from './lib/time.js';
import { fingerprint } from './lib/ids.js';
import { exportGif } from './ui/export-dialog.js';
import { importProjectBundle, exportProjectBundle, BUNDLE_SUFFIX } from './storage/bundle.js';
import { createProject as newProject, makeClip, makeTrack, normalizeClip, RATIOS, FPS_OPTIONS, DEFAULT_ADJUST, DEFAULT_TEXT_STYLE } from './model/project.js';
import * as T from './model/timeline.js';
import { EFFECTS, FILTERS, TRANSITIONS, ANIMATIONS, BLEND_MODES, FONTS, TEXT_PRESETS } from './model/catalog.js';
import { CAPTION_STYLES, applyCaptionStyle } from './model/caption-styles.js';
import { effectParamDefs, normalizeEffectParams } from './model/effect-params.js';
import { EASINGS, isEase, setKey, scaleKeyframes } from './model/keyframes.js';
import { hasCurve } from './model/speed-curve.js';
import { sliceProject } from './model/slice.js';
import { buildCaptionClips, parseSubtitles, subtitleText, captionCues, toSrt } from './media/transcribe.js';
import { exportProject, renderStill, renderFrames, detectCapabilities, outputSize, CONTAINERS, AUDIO_FORMATS } from './engine/exporter.js';
import { mixChunks } from './engine/audio-mix.js';

/* Checking what was asked ------------------------------------------------------ */

const list = (names) => [...names].join(', ');

function only(value, allowed, where) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${where} must be an object with: ${list(allowed)}`);
  for (const k of Object.keys(value)) if (!allowed.includes(k)) throw new Error(`${where}: unknown option "${k}". Known: ${list(allowed)}`);
  return value;
}

function number(v, where, lo = -Infinity, hi = Infinity) {
  const n = Number(v);
  if (typeof v === 'boolean' || v === null || v === '' || !Number.isFinite(n) || n < lo || n > hi) throw new Error(`${where} must be a number${lo > -Infinity ? ` from ${lo}` : ''}${hi < Infinity ? ` to ${hi}` : ''}, got ${JSON.stringify(v)}`);
  return n;
}

function oneOf(v, names, where) {
  if (!names.includes(v)) throw new Error(`${where}: "${v}" is not known. Use one of: ${list(names)}`);
  return v;
}

/** Seconds, or "m:ss.s" / "h:mm:ss", in microseconds. */
function time(v, where) {
  if (typeof v === 'string' && /^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(v)) v = v.split(':').reduce((a, x) => a * 60 + Number(x), 0);
  return Math.round(number(v, where, 0) * US);
}

function hex(v, where) {
  if (!/^#[0-9a-f]{6}$/i.test(String(v))) throw new Error(`${where} must be a color like "#1a2b3c", got ${JSON.stringify(v)}`);
  return v.toLowerCase();
}

const arr = (v, where) => {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new Error(`${where} must be an array`);
  return v;
};

const s = (us) => Math.round(us / 1000) / 1000;
const r3 = (n) => Math.round(n * 1000) / 1000;
const db = (x) => (x > 1e-6 ? Math.round(200 * Math.log10(x)) / 10 : null);
const baseName = (path) => String(path).split('/').pop();

/* Files ------------------------------------------------------------------------ */

async function statFile(path) {
  try {
    return await wandesk.fs.stat(path);
  } catch (err) {
    if (err?.status === 404 || /not found|not exist|ENOENT/i.test(err?.message || '')) return null;
    throw err;
  }
}

async function readFile(path) {
  if (typeof path !== 'string' || !path.startsWith('/')) throw new Error(`File paths start with "/", for example "/Videos/clip.mp4", got ${JSON.stringify(path)}`);
  const st = await statFile(path);
  if (!st) throw new Error(`No file at ${path}`);
  const blob = await wandesk.fs.read(path);
  return new File([blob], baseName(path), { type: blob.type });
}

/** Import files into the library once each: { path: asset }. */
async function importPaths(library, paths, known = {}) {
  const out = new Map();
  const have = Object.values(known);
  for (const path of new Set(paths)) {
    const asset = await library.importFile(await readFile(path));
    if (!asset) throw new Error(`${path} is not a video, picture or sound this app can read`);
    out.set(path, have.find((a) => a.hash === asset.hash) || asset);
  }
  return out;
}

/* One clip from its description ------------------------------------------------- */

const PLACES = ['center', 'top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
const TRANSITION_ALIAS = { crossfade: 'mix', dissolve: 'mix', fade: 'mix', 'fade-black': 'dip-black', 'fade-white': 'dip-white' };
const LOOK = ['x', 'y', 'place', 'scale', 'rotation', 'opacity', 'blend', 'animate', 'keys'];
const PICTURE = ['fit', 'width', 'crop', 'flip', 'filter', 'adjust', 'chroma', ...LOOK];
const TIMING = ['from', 'to', 'duration', 'speed'];
const SOUND = ['volume', 'mute', 'fadeIn', 'fadeOut', 'keepPitch'];
const MAIN = ['file', ...TIMING, ...SOUND, ...PICTURE, 'transition', 'name'];
const OVERLAY = ['file', 'start', ...TIMING, ...SOUND, ...PICTURE, 'name'];
const AUDIO = ['file', 'start', 'end', ...TIMING, ...SOUND, 'loop', 'duck', 'keys', 'name'];
const TEXT = ['text', 'start', 'end', 'duration', 'preset', 'position', 'style', 'fadeIn', 'fadeOut', ...LOOK, 'name'];
const EFFECT = ['effect', 'filter', 'adjust', 'params', 'intensity', 'start', 'end', 'duration'];

function animation(value, kind, length, where) {
  if (!value) return null;
  const spec = typeof value === 'string' ? { id: value } : only(value, ['id', 'duration'], where);
  const def = ANIMATIONS[kind].find((a) => a.id === spec.id);
  if (!def) throw new Error(`${where}: "${spec.id}" is not known. Use one of: ${list(ANIMATIONS[kind].map((a) => a.id))}`);
  const normal = def.whole ? length : kind === 'loop' ? 2 * US : 500_000;
  return { id: def.id, duration: Math.min(length, spec.duration === undefined ? normal : time(spec.duration, `${where}.duration`)) };
}

/** Keyframes { prop: [[t, value] | [t, value, ease]] }, t in seconds from the clip's start. */
function keyframes(spec, clip, allowed, where) {
  only(spec, allowed, where);
  for (const [prop, points] of Object.entries(spec)) {
    const keys = {};
    for (const p of arr(points, `${where}.${prop}`)) {
      if (!Array.isArray(p)) throw new Error(`${where}.${prop} is a list of [seconds from the clip start, value] pairs`);
      const [t, v, ease = 'linear'] = p;
      if (!isEase(ease)) throw new Error(`${where}.${prop}: unknown easing "${ease}". Use one of: ${list(Object.keys(EASINGS))}`);
      setKey(keys, prop, time(t, `${where}.${prop} time`), number(v, `${where}.${prop} value`) / (prop === 'volume' ? 100 : 1), ease);
    }
    if (keys[prop]?.length) clip.keyframes[prop] = keys[prop];
    else delete clip.keyframes[prop];
  }
}

/** Center of a w x h box (frame fractions) put against a side or corner of the frame. */
function placed(place, w, h, margin = 0.03) {
  oneOf(place, PLACES, 'place');
  const x = Math.max(0, 0.5 - w / 2 - margin);
  const y = Math.max(0, 0.5 - h / 2 - margin);
  return { x: place.includes('left') ? -x : place.includes('right') ? x : 0, y: place.includes('top') ? -y : place.includes('bottom') ? y : 0 };
}

function applyLook(clip, spec, where) {
  const tr = clip.transform;
  if (spec.scale !== undefined) tr.scale = number(spec.scale, `${where}.scale`, 0.01, 50);
  if (spec.x !== undefined) tr.x = number(spec.x, `${where}.x`, -5, 5);
  if (spec.y !== undefined) tr.y = number(spec.y, `${where}.y`, -5, 5);
  if (spec.rotation !== undefined) tr.rotation = number(spec.rotation, `${where}.rotation`);
  if (spec.opacity !== undefined) clip.opacity = number(spec.opacity, `${where}.opacity`, 0, 1);
  if (spec.blend !== undefined) clip.blend = oneOf(spec.blend, BLEND_MODES.map((b) => b.id), `${where}.blend`);
  if (spec.animate !== undefined) {
    const a = only(spec.animate, ['in', 'out', 'loop'], `${where}.animate`);
    if ('in' in a) clip.animIn = animation(a.in, 'in', clip.duration, `${where}.animate.in`);
    if ('out' in a) clip.animOut = animation(a.out, 'out', clip.duration, `${where}.animate.out`);
    if ('loop' in a) clip.animLoop = animation(a.loop, 'loop', clip.duration, `${where}.animate.loop`);
  }
}

function applyFades(clip, spec, where, picture) {
  for (const [key, anim, id] of [['fadeIn', 'animIn', 'fade-in'], ['fadeOut', 'animOut', 'fade-out']]) {
    if (spec[key] === undefined) continue;
    const d = Math.min(clip.duration, time(spec[key], `${where}.${key}`));
    if ('volume' in clip) clip[key] = d;
    if (picture) clip[anim] = d ? { id, duration: d } : null;
  }
}

const KEY_PROPS = ['x', 'y', 'scale', 'rotation', 'opacity', 'volume'];

/** Everything about a video, picture or sound clip except its place in time. */
function applyFields(clip, spec, asset, settings, where) {
  const picture = clip.type !== 'audio';
  if (spec.name !== undefined) clip.name = String(spec.name);
  if (spec.volume !== undefined) clip.volume = number(spec.volume, `${where}.volume (percent, 100 = unchanged)`, 0, 1000) / 100;
  if (spec.mute !== undefined) clip.muted = Boolean(spec.mute);
  if (spec.keepPitch !== undefined) clip.keepPitch = Boolean(spec.keepPitch);
  if (picture) {
    if (spec.crop !== undefined) {
      const c = only(spec.crop, ['l', 't', 'r', 'b'], `${where}.crop (fractions cut off each side)`);
      for (const k of Object.keys(c)) clip.crop[k] = number(c[k], `${where}.crop.${k}`, 0, 0.95);
      if (clip.crop.l + clip.crop.r >= 1 || clip.crop.t + clip.crop.b >= 1) throw new Error(`${where}.crop leaves nothing: opposite sides must add up to less than 1`);
    }
    // At scale 1 the picture fits inside the frame.
    const w = asset.width * (1 - clip.crop.l - clip.crop.r) || settings.width;
    const ht = asset.height * (1 - clip.crop.t - clip.crop.b) || settings.height;
    const k = Math.min(settings.width / w, settings.height / ht);
    const [fw, fh] = [(w * k) / settings.width, (ht * k) / settings.height];
    if (spec.fit !== undefined) clip.transform.scale = oneOf(spec.fit, ['contain', 'cover'], `${where}.fit`) === 'cover' ? Math.max(1 / fw, 1 / fh) : 1;
    if (spec.width !== undefined) clip.transform.scale = number(spec.width, `${where}.width (fraction of the frame width)`, 0.01, 10) / fw;
    if (spec.flip !== undefined) {
      oneOf(spec.flip, ['none', 'horizontal', 'vertical', 'both'], `${where}.flip`);
      clip.transform.flipH = spec.flip === 'horizontal' || spec.flip === 'both';
      clip.transform.flipV = spec.flip === 'vertical' || spec.flip === 'both';
    }
    if (spec.scale !== undefined) clip.transform.scale = number(spec.scale, `${where}.scale`, 0.01, 50);
    if (spec.place !== undefined) Object.assign(clip.transform, placed(spec.place, fw * clip.transform.scale, fh * clip.transform.scale));
    if (spec.filter !== undefined) clip.filter = spec.filter ? filterOf(spec.filter, `${where}.filter`) : null;
    if (spec.adjust !== undefined) clip.adjust = adjustOf(spec.adjust, clip.adjust, `${where}.adjust`);
    if (spec.chroma !== undefined) {
      if (!spec.chroma) delete clip.chroma;
      else {
        const c = typeof spec.chroma === 'string' ? { color: spec.chroma } : only(spec.chroma, ['color', 'strength', 'spill'], `${where}.chroma`);
        clip.chroma = { color: hex(c.color, `${where}.chroma.color`), strength: number(c.strength ?? 40, `${where}.chroma.strength`, 0, 100), spill: number(c.spill ?? 0, `${where}.chroma.spill`, 0, 100) };
      }
    }
    applyLook(clip, spec, where);
  }
  applyFades(clip, spec, where, picture);
  // Scale keys replace the size that `fit` chose, and smaller ones would uncover the edges.
  if (spec.fit === 'cover' && spec.keys?.scale?.some?.((k) => k?.[1] < clip.transform.scale * 0.999)) throw new Error(`${where}.keys.scale: with fit "cover" this picture fills the frame from scale ${Math.ceil(clip.transform.scale * 1000) / 1000} up; use values from there, or animate: { loop: "push-in" }`);
  if (spec.keys !== undefined) keyframes(spec.keys, clip, picture ? KEY_PROPS : ['volume'], `${where}.keys`);
}

function filterOf(v, where) {
  const f = typeof v === 'string' ? { id: v } : only(v, ['id', 'intensity'], where);
  oneOf(f.id, FILTERS.map((x) => x.id), where);
  return { id: f.id, intensity: number(f.intensity ?? 100, `${where}.intensity`, 0, 100) };
}

function adjustOf(v, base, where) {
  only(v, Object.keys(DEFAULT_ADJUST), where);
  const out = { ...DEFAULT_ADJUST, ...base };
  for (const k of Object.keys(v)) out[k] = number(v[k], `${where}.${k}`, -100, 100);
  return out;
}

/** The part of the file a clip plays (from, to), its speed and its length on the timeline. */
function applyTiming(clip, spec, asset, where) {
  if (clip.type === 'image') {
    for (const k of ['from', 'to', 'speed']) if (spec[k] !== undefined) throw new Error(`${where}: a picture has no "${k}", only "duration"`);
    if (spec.duration !== undefined) clip.duration = Math.max(T.MIN_CLIP, time(spec.duration, `${where}.duration`));
    return;
  }
  const speed = spec.speed === undefined ? clip.speed : number(spec.speed, `${where}.speed`, 0.1, 100);
  const oldTo = clip.in + clip.duration * clip.speed;
  const from = spec.from === undefined ? clip.in : time(spec.from, `${where}.from`);
  if (spec.to !== undefined && spec.duration !== undefined) throw new Error(`${where}: give "to" (end in the file) or "duration" (length on the timeline), not both`);
  let to = spec.to !== undefined ? time(spec.to, `${where}.to`) : spec.duration !== undefined ? from + time(spec.duration, `${where}.duration`) * speed : oldTo;
  if (to > asset.duration + 50_000) throw new Error(`${where}: ${asset.name} is ${s(asset.duration)} s long, but this needs it up to ${s(to)} s`);
  to = Math.min(to, asset.duration);
  if (to - from < T.MIN_CLIP) throw new Error(`${where}: nothing is left between from ${s(from)} and to ${s(to)} (the file is ${s(asset.duration)} s long)`);
  const was = clip.duration;
  clip.in = from;
  clip.speed = speed;
  clip.duration = Math.max(T.MIN_CLIP, Math.floor((to - from) / speed));
  if (was !== clip.duration && spec.speed !== undefined && clip.keyframes) clip.keyframes = scaleKeyframes(clip.keyframes, clip.duration / was);
}

function mediaClip(spec, asset, settings, where) {
  const clip = makeClip(asset.kind, { assetId: asset.id, name: asset.name });
  if (asset.kind !== 'image') clip.duration = asset.duration;
  applyTiming(clip, spec, asset, where);
  applyFields(clip, spec, asset, settings, where);
  return clip;
}

function span(spec, where, fallback) {
  const start = spec.start === undefined ? 0 : time(spec.start, `${where}.start`);
  if (spec.end !== undefined && spec.duration !== undefined) throw new Error(`${where}: give "end" or "duration", not both`);
  const end = spec.end !== undefined ? time(spec.end, `${where}.end`) : spec.duration !== undefined ? start + time(spec.duration, `${where}.duration`) : fallback(start);
  if (end - start < T.MIN_CLIP) throw new Error(`${where}: it would end (${s(end)} s) before it starts (${s(start)} s)`);
  return { start, end };
}

const STYLE_KEYS = Object.keys(DEFAULT_TEXT_STYLE).concat('boxWidth', 'boxHeight');

function applyText(clip, spec, settings, where) {
  const k = Math.min(settings.width, settings.height) / 1080;
  if (spec.text !== undefined) clip.text = String(spec.text);
  if (spec.name !== undefined) clip.name = String(spec.name);
  if (spec.preset !== undefined) {
    const p = TEXT_PRESETS.find((x) => x.id === oneOf(spec.preset, TEXT_PRESETS.map((x) => x.id), `${where}.preset`));
    const { boxWidth } = clip.style;
    clip.style = { ...DEFAULT_TEXT_STYLE, ...p.style, boxWidth };
    clip.style.size = Math.round(clip.style.size * k);
    clip.preset = p.id;
  }
  if (spec.style !== undefined) {
    only(spec.style, STYLE_KEYS, `${where}.style`);
    if (spec.style.font !== undefined) oneOf(spec.style.font, FONTS.map((f) => f.id), `${where}.style.font`);
    for (const c of Object.keys(spec.style)) if (/color$/i.test(c)) hex(spec.style[c], `${where}.style.${c}`);
    Object.assign(clip.style, spec.style);
  }
  if (spec.position !== undefined) {
    const p = oneOf(spec.position, PLACES, `${where}.position`);
    clip.transform.y = p.startsWith('top') ? -0.36 : p.startsWith('bottom') ? 0.36 : 0;
    clip.transform.x = 0;
    if (/left|right/.test(p) && spec.style?.align === undefined) clip.style.align = p.endsWith('left') ? 'left' : 'right';
  }
  if (spec.place !== undefined) throw new Error(`${where}: texts use "position", not "place"`);
  applyLook(clip, spec, where);
  applyFades(clip, spec, where, true);
  if (spec.keys !== undefined) keyframes(spec.keys, clip, KEY_PROPS.slice(0, 5), `${where}.keys`);
}

function textClip(spec, settings, where) {
  only(spec, TEXT, where);
  if (!String(spec.text ?? '').trim()) throw new Error(`${where}.text is missing`);
  const { start, end } = span(spec, where, (at) => at + 3 * US);
  const clip = makeClip('text', { start, duration: end - start });
  clip.style.boxWidth = Math.round(settings.width * 0.9);
  applyText(clip, { preset: 'clean-caption', position: 'center', ...spec }, settings, where);
  return clip;
}

function effectClip(spec, total, where) {
  only(spec, EFFECT, where);
  const kinds = ['effect', 'filter', 'adjust'].filter((k) => spec[k] !== undefined);
  if (kinds.length !== 1) throw new Error(`${where} needs exactly one of: effect, filter, adjust`);
  const { start, end } = span(spec, where, () => total);
  const clip = makeClip(kinds[0], { start, duration: end - start });
  if (clip.type === 'effect') {
    clip.effect = oneOf(spec.effect, EFFECTS.map((e) => e.id), `${where}.effect`);
    const defs = effectParamDefs(clip.effect);
    if (spec.params) only(spec.params, defs.map((d) => d.key), `${where}.params`);
    clip.params = normalizeEffectParams(clip.effect, spec.params);
  } else if (clip.type === 'filter') {
    const f = filterOf(spec.intensity === undefined ? spec.filter : { id: spec.filter, intensity: spec.intensity }, `${where}.filter`);
    clip.filter = f.id;
    clip.intensity = f.intensity;
  } else clip.adjust = adjustOf(spec.adjust, null, `${where}.adjust`);
  return clip;
}

function transitionOf(v, where) {
  if (!v) return null;
  const t = typeof v === 'string' ? { type: v } : only(v, ['type', 'duration'], where);
  const id = TRANSITION_ALIAS[t.type] || t.type;
  oneOf(id, TRANSITIONS.map((x) => x.id), where);
  return { id, duration: t.duration === undefined ? 500_000 : Math.round(number(t.duration, `${where}.duration`, 0.1, 5) * US) };
}

const pictureEnd = (project) => Math.max(0, ...project.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips.map(T.clipEnd)));

/** Sound clips for one item: repeated when looped, cut at the end of the picture. */
function audioClips(project, spec, asset, where, notes) {
  only(spec, AUDIO, where);
  if (asset.kind === 'image' || !asset.hasAudio) throw new Error(`${where}: ${asset.name} has no sound`);
  const start = spec.start === undefined ? 0 : time(spec.start, `${where}.start`);
  const picture = pictureEnd(project);
  const { from, to, speed, end: endAt, duration, loop, duck, start: at, fadeIn, fadeOut, ...rest } = spec;
  void duck;
  void at;
  const wanted = endAt !== undefined || duration !== undefined ? span({ start: spec.start, end: endAt, duration }, where).end : null;
  const base = makeClip('audio', { assetId: asset.id, name: asset.name, duration: asset.duration });
  applyTiming(base, { ...(from !== undefined && { from }), ...(to !== undefined && { to }), ...(speed !== undefined && { speed }) }, asset, where);
  let end = wanted ?? (picture > start ? (loop ? picture : Math.min(picture, start + base.duration)) : start + base.duration);
  if (loop && wanted === null && picture <= start) throw new Error(`${where}: "loop" needs an "end" or "duration" when there is no picture to follow`);
  if (!loop && wanted !== null && end > start + base.duration + 50_000) throw new Error(`${where}: ${asset.name} plays ${s(base.duration)} s from ${s(start)} s, but should end at ${s(end)} s. Add loop: true to repeat it, or leave out end`);
  if (!loop) end = Math.min(end, start + base.duration);
  if (wanted === null && !loop && start + base.duration > end + 50_000) notes.push(`${asset.name} is cut at ${s(end)} s where the picture ends (it would run to ${s(start + base.duration)} s; give "end" to choose)`);
  const clips = [];
  for (let t = start; t < end - T.MIN_CLIP; t += base.duration) {
    const c = structuredClone(base);
    if (clips.length) c.id = makeClip('audio').id;
    c.start = t;
    c.duration = Math.min(base.duration, end - t);
    clips.push(c);
  }
  if (rest.keys && clips.length > 1) throw new Error(`${where}: "keys" cannot be used with loop`);
  for (const c of clips) applyFields(c, rest, asset, project.settings, where);
  applyFades(clips[0], { fadeIn }, where, false);
  applyFades(clips.at(-1), { fadeOut }, where, false);
  return clips;
}

/** Lower music under the clips whose sound is heard over it. */
function duckUnder(music, others, spec, where) {
  const d = spec === true ? {} : typeof spec === 'number' ? { to: spec } : only(spec, ['to', 'fade'], where);
  const low = number(d.to ?? 25, `${where}.to (percent of its volume)`, 0, 100) / 100;
  const fade = time(d.fade ?? 0.4, `${where}.fade`);
  const spans = [];
  for (const o of others.map((c) => [c.start, T.clipEnd(c)]).sort((a, b) => a[0] - b[0])) {
    const last = spans.at(-1);
    if (last && o[0] - last[1] < 2 * fade) last[1] = Math.max(last[1], o[1]);
    else spans.push([...o]);
  }
  for (const c of music) {
    const level = (t) => spans.reduce((g, [a, b]) => Math.min(g, t <= a - fade || t >= b + fade ? 1 : t < a ? 1 - ((1 - low) * (t - a + fade)) / fade : t > b ? low + ((1 - low) * (t - b)) / fade : low), 1);
    const times = new Set([c.start, T.clipEnd(c)]);
    for (const [a, b] of spans) for (const t of [a - fade, a, b, b + fade]) if (t > c.start && t < T.clipEnd(c)) times.add(t);
    const keys = {};
    for (const t of [...times].sort((a, b) => a - b)) setKey(keys, 'volume', t - c.start, c.volume * level(t));
    c.keyframes.volume = keys.volume;
  }
}

function put(project, clips) {
  for (const clip of clips) T.addClip(project, clip, {});
}

async function captionsInto(project, spec, options, where) {
  const { settings } = project;
  let cues;
  if (typeof spec === 'string') {
    cues = parseSubtitles(await subtitleText(await readFile(spec)));
    if (!cues.length) throw new Error(`${spec} has no subtitles in SubRip (.srt) or WebVTT (.vtt) form`);
  } else {
    cues = arr(spec, where).map((c, i) => {
      only(c, ['start', 'end', 'text'], `${where}[${i}]`);
      const x = { start: time(c.start, `${where}[${i}].start`) / US, end: time(c.end, `${where}[${i}].end`) / US, text: String(c.text ?? '') };
      if (x.end <= x.start) throw new Error(`${where}[${i}] ends before it starts`);
      return x;
    });
  }
  const def = CAPTION_STYLES.find((c) => c.id === oneOf(options.captionStyle ?? 'clean', CAPTION_STYLES.map((c) => c.id), 'captionStyle'));
  const position = oneOf(options.captionPosition ?? 'bottom', ['bottom', 'center', 'top'], 'captionPosition');
  const k = Math.min(settings.width, settings.height) / 1080;
  const clips = buildCaptionClips(cues, { position });
  for (const c of clips) {
    applyCaptionStyle(c, def, DEFAULT_TEXT_STYLE, settings.width);
    c.style.size = options.captionSize !== undefined ? number(options.captionSize, 'captionSize', 4, 600) : Math.round(c.style.size * k);
  }
  return clips;
}

/* What is on the timeline -------------------------------------------------------- */

function report(project, notes = []) {
  const { settings } = project;
  const total = T.projectDuration(project);
  const tracks = project.tracks.filter((t) => t.clips.length).map((t) => ({
    track: t.main ? 'main' : t.kind === 'video' ? 'overlay' : t.kind,
    clips: t.clips.map((c) => {
      const asset = project.assets[c.assetId];
      const timed = c.type === 'video' || c.type === 'audio';
      return {
        id: c.id,
        ...(c.type === 'text' ? { [c.caption ? 'caption' : 'text']: c.text } : asset ? { file: asset.name } : c.type === 'effect' ? { effect: c.effect } : c.type === 'filter' ? { filter: c.filter } : { type: c.type }),
        start: s(c.start), end: s(T.clipEnd(c)), duration: s(c.duration),
        ...(timed && { from: s(c.in), to: s(T.sourceTimeAt(c, T.clipEnd(c))) }),
        ...(timed && c.speed !== 1 && { speed: r3(c.speed) }),
        ...(timed && asset?.hasAudio && { volume: c.muted ? 'muted' : c.keyframes?.volume?.length ? c.keyframes.volume.map((k) => [s(k.t), Math.round(k.v * 100)]) : Math.round(c.volume * 100) }),
        ...(timed && c.fadeIn && { fadeIn: s(c.fadeIn) }),
        ...(timed && c.fadeOut && { fadeOut: s(c.fadeOut) }),
        ...(c.transition && { transition: { type: c.transition.id, duration: s(c.transition.duration) } }),
        ...(c.transform && (c.transform.scale !== 1 || c.transform.x || c.transform.y) && { scale: r3(c.transform.scale), x: r3(c.transform.x), y: r3(c.transform.y) }),
        ...(c.disabled && { off: true }),
      };
    }),
  }));
  const warnings = [...notes];
  const covers = project.tracks.filter((t) => t.kind === 'video' && !t.hidden).flatMap((t) => t.clips.filter((c) => !c.disabled).map((c) => [c.start, T.clipEnd(c)])).sort((a, b) => a[0] - b[0]);
  let at = 0;
  for (const [a, b] of [...covers, [total, total]]) {
    if (covers.length && a - at > 40_000) warnings.push(`No picture from ${s(at)} to ${s(a)} s`);
    at = Math.max(at, b);
  }
  return { projectId: project.id, name: project.name, size: `${settings.width}x${settings.height}`, fps: settings.fps, duration: s(total), tracks, ...(project.markers?.length && { markers: project.markers.map((m) => ({ time: s(m.time), name: m.label || '' })) }), ...(warnings.length && { warnings }) };
}

/* Commands ----------------------------------------------------------------------- */

const SETTINGS = ['ratio', 'width', 'height', 'fps', 'background'];

function applySettings(settings, spec, first) {
  if (spec.width !== undefined || spec.height !== undefined) {
    if (spec.width === undefined || spec.height === undefined) throw new Error('Give both width and height, or a ratio');
    settings.width = Math.round(number(spec.width, 'width', 16, 8192) / 2) * 2;
    settings.height = Math.round(number(spec.height, 'height', 16, 8192) / 2) * 2;
    settings.ratio = RATIOS.find((r) => r.w === settings.width && r.h === settings.height)?.id || 'custom';
  } else if (spec.ratio !== undefined && spec.ratio !== 'original') {
    const r = RATIOS.find((x) => x.id === oneOf(spec.ratio, RATIOS.map((x) => x.id).concat('original'), 'ratio'));
    Object.assign(settings, { width: r.w, height: r.h, ratio: r.id });
  } else if (first?.width) {
    // No shape asked for: the first picture's own.
    Object.assign(settings, { width: Math.round(first.width / 2) * 2, height: Math.round(first.height / 2) * 2, ratio: 'original' });
  }
  if (spec.fps !== undefined) settings.fps = oneOf(Number(spec.fps), FPS_OPTIONS, 'fps');
  if (spec.background !== undefined) settings.background = spec.background === 'blur' ? { type: 'blur', color: '#000000', blur: 0.5 } : { type: 'color', color: hex(spec.background, 'background (a color or "blur")'), blur: 0.5 };
}

const ADD = ['clips', 'overlays', 'audio', 'texts', 'captions', 'captionStyle', 'captionPosition', 'captionSize', 'effects', 'markers'];

/** Read every file an edit names, before anything changes. */
async function prepare(library, project, spec) {
  const paths = [];
  for (const key of ['clips', 'overlays', 'audio']) {
    arr(spec[key], key).forEach((c, i) => {
      only(c, key === 'clips' ? MAIN : key === 'overlays' ? OVERLAY : AUDIO, `${key}[${i}]`);
      if (!c.file) throw new Error(`${key}[${i}].file is missing (a path like "/Videos/a.mp4")`);
      if (!Object.hasOwn(project.assets, c.file)) paths.push(c.file);
    });
  }
  const files = await importPaths(library, paths, project.assets);
  const media = (ref) => files.get(ref) || project.assets[ref];
  const captions = spec.captions === undefined ? [] : await captionsInto(project, spec.captions, spec, 'captions');
  return { files, media, captions };
}

/** Put what a spec describes on the timeline. Media must be prepared. */
function addAll(project, spec, { files, media, captions }, notes, index = null) {
  for (const a of files.values()) project.assets[a.id] = a;
  const { settings } = project;
  const main = T.mainTrack(project);
  const visual = (c, i, key) => {
    const a = media(c.file);
    if (a.kind === 'audio') throw new Error(`${key}[${i}]: ${a.name} is sound only; put it in "audio"`);
    return a;
  };
  const shared = transitionOf(spec.transition, 'transition');
  const clips = arr(spec.clips, 'clips').map((c, i) => ({ c, clip: mediaClip(c, visual(c, i, 'clips'), settings, `clips[${i}]`) }));
  main.clips.splice(index ?? main.clips.length, 0, ...clips.map((x) => x.clip));
  T.compactMain(project);
  const before = clips.length && main.clips[main.clips.indexOf(clips[0].clip) - 1];
  if (before && shared && !before.transition) T.setTransition(project, before.id, shared.id, shared.duration);
  clips.forEach(({ c, clip }, i) => {
    const t = c.transition === undefined ? shared : transitionOf(c.transition, `clips[${i}].transition`);
    const last = main.clips.at(-1) === clip;
    if (last && c.transition) notes.push(`clips[${i}].transition is ignored: a transition goes into the next clip, and there is none`);
    if (!t || last) return;
    T.setTransition(project, clip.id, t.id, t.duration);
    const got = clip.transition?.duration || 0;
    if (got < t.duration) notes.push(`The transition after clips[${i}] is ${s(got)} s instead of ${s(t.duration)} s: the clips are too short`);
  });
  arr(spec.overlays, 'overlays').forEach((c, i) => {
    const { start, ...rest } = c;
    const clip = mediaClip(rest, visual(c, i, 'overlays'), settings, `overlays[${i}]`);
    clip.start = start === undefined ? 0 : time(start, `overlays[${i}].start`);
    put(project, [clip]);
  });
  const beds = [];
  arr(spec.audio, 'audio').forEach((c, i) => {
    const made = audioClips(project, c, media(c.file), `audio[${i}]`, notes);
    put(project, made);
    if (c.duck) beds.push({ made, duck: c.duck, i });
  });
  const ducked = new Set(beds.flatMap((b) => b.made));
  for (const b of beds) {
    const others = project.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips).filter((c) => !ducked.has(c) && !c.muted);
    if (!others.length) notes.push(`audio[${b.i}].duck does nothing: there is no other audio item to lower it under`);
    else duckUnder(b.made, others, b.duck, `audio[${b.i}].duck`);
  }
  const texts = arr(spec.texts, 'texts').map((t, i) => textClip(t, settings, `texts[${i}]`));
  const picture = T.projectDuration(project);
  put(project, texts);
  put(project, captions);
  const total = T.projectDuration(project);
  if (picture && total > picture + 40_000) notes.push(`Texts run to ${s(total)} s, past the end of the picture and sound (${s(picture)} s)`);
  put(project, arr(spec.effects, 'effects').map((e, i) => effectClip(e, picture || total, `effects[${i}]`)));
  arr(spec.markers, 'markers').forEach((m, i) => {
    only(m, ['time', 'name'], `markers[${i}]`);
    (project.markers ||= []).push({ id: makeClip('audio').id, time: time(m.time, `markers[${i}].time`), label: String(m.name ?? ''), color: '#f5b83d' });
  });
  for (const t of project.tracks) t.clips = t.clips.map((c) => Object.assign(c, normalizeClip(c)));
}

let sheet = null;
let job = null;

/**
 * The stills over the whole app until a click, Escape or the next command. Not a
 * <dialog>: app_screenshot copies the page, and a copy has no top layer to show it in.
 */
function showSheet(canvas) {
  canvas.style.cssText = 'max-width:100%;max-height:100%';
  const el = h('div', { onclick: () => close() }, canvas);
  el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;background:#17181b';
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    el.remove();
    removeEventListener('keydown', onKey, true);
    sheet = null;
  };
  addEventListener('keydown', onKey, true);
  document.body.append(el);
  return { close };
}

export function createAssistant({ library, openProject, getEditor, current }) {
  const project = () => current().ctx.store.project;

  async function freeName(name) {
    const taken = new Set((await library.listProjects()).map((p) => p.name));
    let out = name;
    for (let n = 2; taken.has(out); n++) out = `${name} ${n}`;
    return out;
  }

  async function stored() {
    if (!(await library.flushUploads())) throw new Error('The project is on the timeline, but its media could not be stored. Check disk space, then run project.save');
  }

  async function open(id) {
    const now = getEditor()?.ctx?.store.project.id;
    if (now === id) return;
    if (await library.isProjectOpen(id)) throw new Error('This project is open in another window. Close it there first, or work in that window');
    await openProject(id);
    if (getEditor()?.ctx?.store.project.id !== id) throw new Error('The project did not open');
  }

  async function build(spec) {
    only(spec, ['name', 'replace', 'transition', ...SETTINGS, ...ADD], 'project.build');
    if (!ADD.some((k) => spec[k]?.length)) throw new Error('project.build needs something to show: clips, overlays, audio, texts or captions');
    const base = newProject({ name: 'Video' });
    const { files } = await prepare(library, base, { clips: spec.clips, overlays: spec.overlays, audio: spec.audio });
    const first = [...arr(spec.clips), ...arr(spec.overlays)].map((c) => files.get(c.file)).find((a) => a.width);
    applySettings(base.settings, spec, first);
    const media = (ref) => files.get(ref);
    const captions = spec.captions === undefined ? [] : await captionsInto(base, spec.captions, spec, 'captions');
    const notes = [];
    addAll(base, spec, { files, media, captions }, notes);
    T.pruneTracks(base);
    if (spec.replace) {
      const { store } = current().ctx;
      store.update('Replace timeline', (p) => {
        Object.assign(p.assets, base.assets);
        Object.assign(p, { settings: base.settings, tracks: base.tracks, markers: base.markers });
        delete p.range;
        if (spec.name) p.name = String(spec.name);
      });
      store.seek(0);
      await saveNow();
    } else {
      base.name = await freeName(String(spec.name || 'Video'));
      await library.saveProject(base);
      await open(base.id);
      await stored();
    }
    return report(project(), notes);
  }

  async function saveNow() {
    const { saver, ctx } = current();
    await saver.save();
    if (saver.status === 'error') throw new Error('Could not save the project');
    await stored();
    return { projectId: ctx.store.project.id, name: ctx.store.project.name, saved: true };
  }

  async function edit(spec) {
    only(spec, ['cut', 'split', 'set', 'add', 'remove', 'order', 'settings', 'name'], 'project.edit');
    const { store } = current().ctx;
    const add = spec.add === undefined ? {} : only(spec.add, ['at', 'transition', ...ADD], 'add');
    const ready = await prepare(library, project(), add);
    const notes = [];
    store.update('Edit project', (p) => {
      const main = T.mainTrack(p);
      const find = (id, where) => {
        const f = T.findClip(p, id);
        if (!f) throw new Error(`${where}: no clip "${id}". project.read lists the clip ids`);
        if (f.track.locked) throw new Error(`${where}: the clip's track is locked`);
        return f;
      };
      if (spec.name !== undefined) p.name = String(spec.name);
      if (spec.settings !== undefined) applySettings(p.settings, only(spec.settings, SETTINGS, 'settings'), null);
      const cuts = arr(spec.cut, 'cut').map((c, i) => {
        if (!Array.isArray(c) || c.length !== 2) throw new Error(`cut[${i}] is a [from, to] pair of timeline seconds`);
        const [a, b] = c.map((v) => time(v, `cut[${i}]`));
        if (b - a < T.MIN_CLIP) throw new Error(`cut[${i}]: ${s(a)} to ${s(b)} s leaves nothing to cut`);
        return [a, b];
      }).sort((x, y) => y[0] - x[0]);
      if (cuts.some(([, b], i) => i && b > cuts[i - 1][0])) throw new Error('cut: the ranges overlap');
      const splits = arr(spec.split, 'split').map((v, i) => time(v, `split[${i}]`));
      if (cuts.length && splits.length) throw new Error('Use cut and split in separate project.edit calls, since a cut moves the times');
      for (const [a, b] of cuts) T.removeRange(p, a, b);
      for (const at of splits) if (!T.splitAt(p, at, main.clips.map((c) => c.id)).length) throw new Error(`split: no clip of the main track runs through ${s(at)} s`);
      const oldEnd = pictureEnd(p);
      const relink = T.captureLinks(p);
      const fixed = new Map();
      arr(spec.remove, 'remove').forEach((id, i) => {
        const { track, clip } = find(id, `remove[${i}]`);
        track.clips.splice(track.clips.indexOf(clip), 1);
      });
      arr(spec.set, 'set').forEach((patch, i) => {
        const where = `set[${i}]`;
        const { clip, track } = find(patch?.clip, where);
        const { clip: _id, start, end, ...rest } = patch;
        void _id;
        if (start !== undefined && track.main) throw new Error(`${where}: clips on the main track play one after another; use "order" to move them`);
        if (start !== undefined) fixed.set(clip, (clip.start = time(start, `${where}.start`)));
        const len = end === undefined ? null : time(end, `${where}.end`) - clip.start;
        if (len !== null && len < T.MIN_CLIP) throw new Error(`${where}.end is before the clip starts (${s(clip.start)} s)`);
        const asset = p.assets[clip.assetId];
        if (clip.type === 'video' || clip.type === 'audio' || clip.type === 'image') {
          only(rest, [...(track.main ? MAIN : OVERLAY).filter((k) => k !== 'file' && k !== 'start')], where);
          const timing = Object.fromEntries(Object.entries(rest).filter(([k]) => TIMING.includes(k)));
          if (len !== null) timing.duration = len / US;
          if (Object.keys(timing).length) {
            if (hasCurve(clip)) throw new Error(`${where}: this clip has a speed curve; change it in the editor`);
            applyTiming(clip, timing, asset, where);
          }
          applyFields(clip, rest, asset, p.settings, where);
          if (rest.volume !== undefined && rest.keys === undefined && clip.keyframes.volume) delete clip.keyframes.volume;
          if (rest.transition !== undefined) clip.transition = transitionOf(rest.transition, `${where}.transition`);
        } else {
          if (rest.duration !== undefined || len !== null) clip.duration = Math.max(T.MIN_CLIP, len ?? time(rest.duration, `${where}.duration`));
          delete rest.duration;
          if (clip.type === 'text') applyText(clip, only(rest, TEXT, where), p.settings, where);
          else if (Object.keys(rest).length) throw new Error(`${where}: an ${clip.type} clip takes only start, end and duration here; remove it and add another`);
        }
        Object.assign(clip, normalizeClip(clip));
      });
      if (spec.order !== undefined) {
        const ids = arr(spec.order, 'order');
        if (ids.length !== main.clips.length || new Set(ids).size !== ids.length || ids.some((id) => !main.clips.find((c) => c.id === id))) throw new Error(`order must list every clip of the main track once: ${list(main.clips.map((c) => c.id))}`);
        // What lies over one shot follows it; what spans several (a filter, a title bar) stays.
        const inside = (c) => main.clips.some((m) => c.start >= m.start && T.clipEnd(c) <= T.clipEnd(m) + 1000);
        for (const t of p.tracks) if (!t.main) for (const c of t.clips) if (!fixed.has(c) && !inside(c)) fixed.set(c, c.start);
        main.clips = ids.map((id) => main.clips.find((c) => c.id === id));
      }
      T.compactMain(p);
      relink();
      for (const [clip, at] of fixed) clip.start = at;
      for (const t of p.tracks) T.sortTrack(t);
      if (spec.add !== undefined) {
        const at = add.at === undefined ? null : number(add.at, 'add.at (0 = before the first clip)', 0, main.clips.length);
        const follow = T.captureLinks(p);
        const overlaysAndMore = { ...add, clips: undefined, transition: undefined };
        delete overlaysAndMore.at;
        addAll(p, { clips: add.clips, transition: add.transition }, { ...ready, captions: [] }, notes, at);
        follow();
        addAll(p, overlaysAndMore, ready, notes);
      }
      // Music that stopped with the picture goes on stopping with it.
      const end = pictureEnd(p);
      const set = new Set(arr(spec.set, 'set').map((c) => c.clip));
      if (end && end < oldEnd) for (const c of p.tracks.filter((t) => t.kind === 'audio').flatMap((t) => [...t.clips])) {
        if (Math.abs(T.clipEnd(c) - oldEnd) > 50_000 || c.start >= end - T.MIN_CLIP || set.has(c.id)) continue;
        if (T.trimClip(p, c.id, 'end', end)) notes.push(`${c.name || c.id} now ends with the picture at ${s(end)} s`);
      }
      const wanted = new Map(main.clips.filter((c) => c.transition).map((c) => [c.id, c.transition.duration]));
      T.cleanupTransitions(p);
      for (const [id, d] of wanted) {
        const c = T.findClip(p, id)?.clip;
        if (c && (c.transition?.duration || 0) < d) notes.push(`The transition after ${id} is now ${s(c.transition?.duration || 0)} s: there is no room for ${s(d)} s`);
      }
    });
    await saveNow();
    return report(project(), notes);
  }

  /* Looking at it ---- */

  async function check(spec) {
    only(spec, ['times', 'sound'], 'project.check');
    sheet?.close();
    const p = project();
    const total = T.projectDuration(p);
    if (!total) throw new Error('The timeline is empty');
    let times = spec.times;
    if (times === undefined) {
      const n = Math.min(9, Math.max(4, Math.round(total / US)));
      times = Array.from({ length: n }, (_, i) => r3(((i + 0.5) * total) / n / US));
    }
    if (!Array.isArray(times) || !times.length || times.length > 16) throw new Error('times is a list of 1 to 16 moments in seconds');
    const { width: W, height: H } = p.settings;
    const cols = Math.min(times.length, W > H ? 3 : 4);
    const rows = Math.ceil(times.length / cols);
    const k = Math.min((innerWidth - 32) / cols / W, (innerHeight - 32 - 26 * rows) / rows / H, 640 / W);
    const [w, hh] = [Math.round(W * k), Math.round(H * k)];
    const canvas = h('canvas', { width: cols * (w + 8), height: rows * (hh + 26) });
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const stills = [];
    const moments = times.map((t, i) => time(t, `times[${i}]`)).sort((a, b) => a - b);
    if (moments.at(-1) > total) throw new Error(`times: ${s(moments.at(-1))} is past the end (${s(total)} s)`);
    const scale = Math.min(1, Math.max(320, w * 1.5) / W);
    for await (const f of renderFrames(p, library, { width: W * scale, height: H * scale, times: moments })) {
      const i = f.index;
      const at = moments[i];
      const [x, y] = [(i % cols) * (w + 8), Math.floor(i / cols) * (hh + 26)];
      g.drawImage(f.canvas, x, y, w, hh);
      const px = g.getImageData(x, y, w, hh).data;
      let sum = 0;
      for (let j = 0; j < px.length; j += 4) sum += 0.2126 * px[j] + 0.7152 * px[j + 1] + 0.0722 * px[j + 2];
      const brightness = Math.round((sum / (px.length / 4) / 255) * 100);
      stills.push({ time: s(at), brightness, ...(brightness < 3 && { black: true }) });
      g.fillStyle = '#888888';
      g.font = '14px sans-serif';
      g.fillText(`${s(at)} s`, x + 2, y + hh + 18);
    }
    const sound = spec.sound === false ? undefined : await levels(p, total);
    sheet = showSheet(canvas);
    return { duration: s(total), stills, ...(sound && { sound }), shown: 'The stills are on screen now: take app_screenshot to look at them. The next project command closes them.' };
  }

  /** Loudness over time: RMS per second (dBFS), peak and silent stretches. */
  async function levels(p, total) {
    const rate = 24000;
    const step = Math.max(1, Math.ceil(total / US / 60));
    const sums = new Float64Array(Math.ceil(total / US / step));
    let peak = 0;
    let at = 0;
    for await (const { channels, frames } of mixChunks(p, library, { end: total, sampleRate: rate, channels: 2 })) {
      for (let i = 0; i < frames; i++) {
        const [l, r] = [channels[0][i], channels[1][i]];
        peak = Math.max(peak, Math.abs(l), Math.abs(r));
        const b = Math.floor((at + i) / rate / step);
        if (b < sums.length) sums[b] += (l * l + r * r) / 2;
      }
      at += frames;
    }
    const values = [...sums].map((x, i) => db(Math.sqrt(x / Math.max(1, Math.min(rate * step, (total / US) * rate - i * rate * step)))));
    return { peakDb: db(peak), ...(peak >= 0.999 && { clipping: true }), secondsPerValue: step, rmsDb: values, note: 'null = silence' };
  }

  /* Writing files ---- */

  const FORMATS = { mp4: 'video', mov: 'video', webm: 'video', wav: 'audio', m4a: 'audio', ogg: 'audio', flac: 'audio', gif: 'gif', srt: 'srt', png: 'still', jpg: 'still', jpeg: 'still' };

  /** Only a new file, or one the caller agreed to replace, and never a file this project is made from. */
  async function writable(path, overwrite) {
    const st = await statFile(path);
    if (!st) return;
    if (st.is_dir || st.isDirectory) throw new Error(`${path} is a folder; give a file name too`);
    const twins = Object.values(project().assets).filter((a) => a.size === st.size);
    if (twins.length) {
      const hash = await fingerprint(await wandesk.fs.read(path));
      if (twins.some((a) => a.hash === hash)) throw new Error(`${path} is a source file of this project and will not be replaced. Choose another name`);
    }
    if (!overwrite) throw new Error(`${path} already exists. Choose another name, or pass overwrite: true if it may be replaced`);
  }

  async function produce(p, spec, ext, name, options) {
    const kind = FORMATS[ext];
    if (kind === 'gif') return exportGif(p, library, { name, gifWidth: number(spec.width ?? 480, 'width', 16, 1920), gifFps: number(spec.fps ?? 12, 'fps', 1, 30), gifLoop: true }, options);
    const fps = spec.fps === undefined ? p.settings.fps : number(spec.fps, 'fps', 1, 60);
    const resolution = spec.resolution === undefined ? Math.min(p.settings.width, p.settings.height) : number(spec.resolution, 'resolution (pixels of the short side, e.g. 1080)', 16, 4320);
    const settings = { name, fps, resolution, bitrate: spec.mbps !== undefined ? 'custom' : oneOf(spec.quality ?? 'balanced', ['small', 'balanced', 'high'], 'quality'), customMbps: spec.mbps === undefined ? 12 : number(spec.mbps, 'mbps', 0.1, 200) };
    if (kind === 'audio') return exportProject(p, library, { ...settings, audioFormat: ext }, { kind, ...options });
    const { width, height } = outputSize(p.settings.width, p.settings.height, resolution);
    const caps = await detectCapabilities({ width, height, fps });
    const codec = CONTAINERS[ext].video.find((c) => caps.video.includes(c));
    if (!codec) throw new Error(`This computer cannot encode ${ext} at ${width}x${height}. It can encode: ${list(caps.video) || 'nothing at this size'}; try a lower resolution or .mp4`);
    return exportProject(p, library, { ...settings, format: ext, codec }, { kind, ...options });
  }

  async function exportTo(spec) {
    only(spec, ['path', 'resolution', 'fps', 'quality', 'mbps', 'width', 'from', 'to', 'at', 'overwrite', 'wait'], 'project.export');
    const { path } = spec;
    if (typeof path !== 'string' || !path.startsWith('/')) throw new Error('path is the file to write, for example "/Videos/trip.mp4"');
    const full = project();
    const total = T.projectDuration(full);
    if (path.toLowerCase().endsWith(BUNDLE_SUFFIX)) {
      await writable(path, spec.overwrite);
      const { blob, missing } = await exportProjectBundle(library, full);
      await wandesk.fs.write(path, blob, { overwrite: Boolean(spec.overwrite), createMissingParents: true });
      return { done: true, path, bytes: blob.size, ...(missing?.length && { missing }) };
    }
    const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase();
    const kind = FORMATS[ext];
    if (ext === 'mp3') throw new Error('Video Studio cannot write mp3. Export .m4a or .wav, or export .wav and convert it in Audio Studio: audio.export {path: "/Music/name.mp3"}');
    if (!kind) throw new Error(`Unknown format in "${path}". Use one of: ${list(Object.keys(FORMATS))} or ${BUNDLE_SUFFIX}`);
    if (job && !job.done) throw new Error(`Still writing ${job.path} (${Math.round(job.fraction * 100)}%). Wait with project.exportStatus {}, or stop it with project.exportStatus {cancel: true}`);
    if (!total) throw new Error('The timeline is empty');
    await writable(path, spec.overwrite);
    const write = (blob) => wandesk.fs.write(path, blob, { overwrite: Boolean(spec.overwrite), createMissingParents: true });
    if (kind === 'srt') {
      const cues = captionCues(full);
      if (!cues.length) throw new Error('There are no captions to export');
      await write(new Blob([toSrt(cues)], { type: 'application/x-subrip' }));
      return { done: true, path, captions: cues.length };
    }
    if (kind === 'still') {
      const at = Math.min(time(spec.at ?? 0, 'at'), total - 1);
      const bmp = await renderStill(full, library, at, { maxWidth: full.settings.width });
      const cv = h('canvas', { width: bmp.width, height: bmp.height });
      cv.getContext('2d').drawImage(bmp, 0, 0);
      const size = `${bmp.width}x${bmp.height}`;
      bmp.close();
      const blob = await new Promise((r) => cv.toBlob(r, ext === 'png' ? 'image/png' : 'image/jpeg', 0.92));
      await write(blob);
      return { done: true, path, size, bytes: blob.size, time: s(at) };
    }
    const from = spec.from === undefined ? 0 : time(spec.from, 'from');
    const to = spec.to === undefined ? total : Math.min(total, time(spec.to, 'to'));
    if (to - from < T.MIN_CLIP) throw new Error(`Nothing to export between ${s(from)} and ${s(to)} s; the video is ${s(total)} s long`);
    const p = from > 0 || to < total ? sliceProject(full, from, to) : full;
    const controller = new AbortController();
    const mine = { path, fraction: 0, remaining: null, done: false, controller };
    job = mine;
    mine.promise = (async () => {
      const name = baseName(path).slice(0, -ext.length - 1);
      const r = await produce(p, spec, ext, name, { signal: controller.signal, onProgress: (x) => {
        x.preview?.close?.();
        mine.fraction = x.fraction;
        mine.remaining = x.remaining;
      } });
      try {
        controller.signal.throwIfAborted();
        await write(r.blob);
      } finally {
        await r.release?.();
      }
      return {
        done: true, path, bytes: r.blob.size, duration: s(r.duration),
        ...(r.width && { size: `${r.width}x${r.height}` }), ...(r.codec && { fps: spec.fps ?? p.settings.fps, videoCodec: r.codec, audioCodec: r.audioCodec || 'none (no sound on the timeline)' }),
        ...(kind === 'audio' && { format: AUDIO_FORMATS[ext].label }), took: Math.round(r.elapsed),
        ...(ext === 'mp4' && r.audioCodec === 'opus' && { note: 'This computer has no AAC encoder, so the sound is Opus. Chrome, VLC and Android play it; QuickTime and iPhones may play the picture without sound.' }),
      };
    })();
    mine.promise.then((r) => { mine.result = r; }, (err) => { mine.error = err; }).finally(() => { mine.done = true; });
    return status({ wait: spec.wait });
  }

  async function status(spec = {}) {
    only(spec, ['wait', 'cancel'], 'project.exportStatus');
    if (!job) return { done: true, note: 'No export has been started since the app opened' };
    if (spec.cancel && !job.done) job.controller.abort(new DOMException('Export canceled', 'AbortError'));
    const wait = number(spec.wait ?? 40, 'wait', 0, 580) * 1000;
    await Promise.race([job.promise.catch(() => {}), new Promise((r) => setTimeout(r, wait))]);
    await null;
    if (!job.done) return { done: false, path: job.path, percent: Math.floor(job.fraction * 100), secondsLeft: job.remaining === null ? null : Math.ceil(job.remaining), next: 'project.exportStatus {} waits for it; the file appears at the path only when done' };
    if (job.error) {
      if (job.error.name === 'AbortError') return { done: true, canceled: true, path: job.path };
      throw new Error(`Export failed: ${job.error.message}`);
    }
    return job.result;
  }

  async function openAny(spec) {
    const { id, name, file } = only(spec, ['id', 'name', 'file'], 'project.open');
    if (file) {
      const { project: p } = await importProjectBundle(library, await readFile(file));
      await open(p.id);
      return report(project());
    }
    const all = await library.listProjects();
    const found = id ? all.find((p) => p.id === id) || { id } : all.filter((p) => p.name === name);
    if (Array.isArray(found)) {
      if (found.length !== 1) throw new Error(found.length ? `${found.length} projects are called "${name}"; open one by id: ${list(found.map((p) => p.id))}` : `No project is called "${name}". Projects: ${list(all.map((p) => p.name)) || 'none'}`);
      await open(found[0].id);
    } else await open(found.id);
    return report(project());
  }

  async function importMedia({ files }) {
    const { store } = current().ctx;
    const got = await importPaths(library, arr(files, 'files'), store.project.assets);
    store.update('Import media', (p) => { for (const a of got.values()) p.assets[a.id] = a; });
    await stored();
    return { media: [...got].map(([file, a]) => ({ file, id: a.id, kind: a.kind, ...(a.duration && { duration: s(a.duration) }), ...(a.width && { size: `${a.width}x${a.height}` }), ...(a.kind === 'video' && { fps: a.fps, sound: a.hasAudio }) })) };
  }

  const closing = (fn) => async (args = {}) => {
    sheet?.close();
    return fn(args);
  };
  return {
    build: closing(build), edit: closing(edit), read: closing(async () => report(project())), check, exportTo: closing(exportTo), status, open: closing(openAny), save: closing(saveNow), importMedia: closing(importMedia),
  };
}
