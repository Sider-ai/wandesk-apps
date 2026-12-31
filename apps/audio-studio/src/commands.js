import { getEffect } from './effects/registry.js';
import { createAssistant } from './assistant.js';
import { createRegistry, shortcuts } from '../../../shared/tool-registry.mjs';

const effectArgs = {
  'fx.fadeIn': { curve: 'number (default 0)' },
  'fx.fadeOut': { curve: 'number (default 0)' },
  'fx.normalizePeak': { peak: 'dB (default -0.1)' },
};

// These open a window that waits for the user; what to call instead.
const DIALOGS = {
  'file.open': 'audio.open {path: "/Music/name.wav"}',
  'file.newAudio': 'audio.generate {parts} or audio.process {file, steps}',
  'file.newSession': 'mix.build {tracks}',
  'file.exportFile': 'audio.export {path: "/Music/name.mp3"}',
  'file.saveAs': 'audio.export {path: "/Music/name.wav"}',
  'file.saveCopy': 'audio.export {path: "/Music/name.wav"}',
  'file.saveSelectionAs': 'audio.export {path, from, to}',
};

export function createCommands(app) {
  const assistant = createAssistant(app);
  const native = app.commands;
  function state() {
    const doc = app.active;
    return {
      title: document.title, hasDocument: Boolean(doc), kind: doc?.kind ?? null,
      name: doc?.name ?? null, duration: doc?.duration ?? null, sampleRate: doc?.sampleRate ?? null,
    };
  }

  function list({ query }) {
    const q = String(query || '').trim().toLowerCase();
    const commands = [...native.commands.values()].map(({ id, category }) => ({
      id, title: native.label(id) || id, category: category || '',
    })).filter(c => [c.id, c.title, c.category].some(s => s.toLowerCase().includes(q))).slice(0, 60);
    return { commands };
  }

  async function execute({ id, params }) {
    if (!native.get(id)) throw new Error(`Unknown audio-studio command: ${id}`);
    if (DIALOGS[id]) throw new Error(`${id} opens a window for the user. Use ${DIALOGS[id]}`);
    if (!native.isEnabled(id, params)) throw new Error(`Command unavailable: ${id}`);
    if (native.get(id).effectCommand && !params?.repeat) {
      const { preset, ...rest } = params || {};
      params = { values: assistant.effectOf(id.slice(3), rest.values ?? rest, id, preset).values };
    }
    const doc = app.active;
    const { state: before, dirty } = doc || {};
    const result = await native.run(id, params, { throwOnError: true });
    if (id === 'file.save' && dirty && result === false) throw new Error('Could not save the audio document');
    if (native.get(id)?.effectCommand && result === false) throw new Error('Effect was not applied');
    const note = doc?.state !== before && assistant.protect(doc);
    return { executed: id, ...(note && { note }) };
  }

  const command = (id, group, summary, args, run) => ({ id, group, summary, args, run });
  const range = 'from, to: seconds, optional';
  const jobs = [
    command('audio.process', 'audio', 'Edit one file, or join several, in steps and write the result. The source is never changed', { file: '"/Music/a.wav"; without it, the open tab', files: 'to join: [path or { file, from, to, gap, crossfade }]', gap: 's between joined files', crossfade: 's of overlap between them', steps: '[{ op, ... }]: trim, cut, insertSilence, trimSilence, tightenPauses, denoise, loudness, normalize, gain, fadeIn, fadeOut, speed, pitch, effect, mute, reverse, mono, stereo, append, mix, marker', export: 'path, { path, bitrate, sampleRate, channels, bitDepth, overwrite } or a list of them', name: 'tab name', replaceOriginal: 'true, without export, only when the user asked to change the file itself' }, assistant.process),
    command('audio.analyze', 'audio', 'Duration, loudness, peak, pauses and level over time', { file: 'path; without it, the open tab', threshold: 'dB below which it counts as silence, default found from the audio', minSilence: 's, default 0.3' }, assistant.analyze),
    command('audio.generate', 'audio', 'Make tones, chords, sweeps, noise or silence', { parts: '[{ tone: Hz | "A4" | [chord], to, waveform } | { noise } with duration, db, fade | { silence: s }]', repeat: 'times', steps: 'as in audio.process', export: 'as in audio.process', name: 'tab name', sampleRate: '48000', channels: '2' }, assistant.generate),
    command('audio.export', 'audio', 'Write the open tab (a session is mixed down) or a file in another format', { path: '.wav .mp3 .flac .aif .m4a .opus .ogg', file: 'convert this file instead of the open tab', bitrate: 'kbps', sampleRate: 'Hz', channels: '1 or 2', bitDepth: '16, 24, 32', range, parts: '[{ path, from, to }] several files at once', loudness: 'LUFS target', overwrite: 'true to replace an existing file' }, assistant.exportTo),
    command('audio.open', 'audio', 'Open an audio file or an .asesx session in a tab', { path: 'path' }, assistant.open),
    command('mix.build', 'mix', 'Make a multitrack mix in one call', { tracks: '[{ name, db, pan, mute, fx: [{ effect, preset, values }], duck: true | { under, by, fade }, clips: [{ file, at, from, to, duration, db, fadeIn, fadeOut, loop }] }]', markers: '[{ at, name }]', save: '"/Music/name.asesx"', export: 'as in audio.process', loudness: 'LUFS target of the export', overwrite: 'true to replace existing files', name: 'tab name', sampleRate: '48000' }, assistant.buildMix),
    command('mix.read', 'mix', 'Tracks and clips of the open session', {}, async () => assistant.readMix()),
    command('mix.edit', 'mix', 'Change the open session in one undo step', { set: '[{ clip: id, at, from, to, duration, db, fadeIn, fadeOut, mute }]', setTracks: '[{ track: name, db, pan, mute, fx, duck, name }]', addTracks: 'as tracks in mix.build', remove: '[clip ids]', removeTracks: '[names]', save: 'path', export: 'as in audio.process', loudness: 'LUFS', overwrite: 'true' }, assistant.editMix),
  ];

  const tools = [
    { id: 'get_state', group: 'project', summary: 'Inspect the active audio document', args: {}, run: state },
    { id: 'list_commands', group: 'project', summary: 'Find up to 60 native commands', args: { query: 'optional string' }, run: list },
    { id: 'run_command', group: 'project', summary: 'Run a native command', args: { id: 'string', params: 'optional object' }, run: execute },
  ];
  function schema(id) {
    const effect = native.get(id)?.effectCommand && getEffect(id.slice(3));
    if (effect) return { ...(effect.presets.length && { preset: effect.presets.map((p) => p.name).join(' | ') }), ...Object.fromEntries(effect.params.map((p) => [p.id, assistant.describe(p)])) };
    return effectArgs[id] ?? { params: 'optional native arguments' };
  }

  const registry = createRegistry(() => [
    ...jobs,
    ...tools,
    ...Array.from(native.commands.keys(), id => ({
      id, group: id.split('.')[0].toLowerCase(), summary: native.label(id) || id,
      args: schema(id),
      run: args => execute({ id, params: args.params ?? args }),
    })),
  ]);

  // Keep the original registry's map, bound methods and shortcut state accessible.
  const commands = new Proxy(registry.commands, {
    get(target, key) {
      if (!(key in native)) return Reflect.get(target, key);
      const value = native[key];
      return typeof value === 'function' ? value.bind(native) : value;
    },
  });
  return {
    app, commands, exec: registry.exec,
    ...shortcuts(registry, { overview: 'get_state', saveToCloud: 'file.save', undo: 'edit.undo', redo: 'edit.redo' }),
    tools: tools.map(t => t.id),
    async tool(action, args = {}) {
      const tool = tools.find(t => t.id === action);
      if (!tool) throw new Error(`Unknown audio-studio action: ${action}`);
      return { ok: true, ...await tool.run(args) };
    },
  };
}
