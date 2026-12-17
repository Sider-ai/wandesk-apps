import { defaults, getEffect } from './effects/registry.js';
import { createRegistry, shortcuts } from '../../../shared/tool-registry.mjs';

const effectArgs = {
  'fx.fadeIn': { curve: 'number (default 0)' },
  'fx.fadeOut': { curve: 'number (default 0)' },
  'fx.normalizePeak': { peak: 'dB (default -0.1)' },
};

export function createCommands(app) {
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
    if (!native.isEnabled(id, params)) throw new Error(`Command unavailable: ${id}`);
    const dirty = app.active?.dirty;
    const result = await native.run(id, params, { throwOnError: true });
    if (id === 'file.save' && dirty && result === false) throw new Error('Could not save the audio document');
    if (native.get(id)?.effectCommand && result === false) throw new Error('Effect was not applied');
    return { executed: id };
  }

  const tools = [
    { id: 'get_state', group: 'project', summary: 'Inspect the active audio document', args: {}, run: state },
    { id: 'list_commands', group: 'project', summary: 'Find up to 60 native commands', args: { query: 'optional string' }, run: list },
    { id: 'run_command', group: 'project', summary: 'Run a native command', args: { id: 'string', params: 'optional object' }, run: execute },
  ];
  function schema(id) {
    const effect = native.get(id)?.effectCommand && getEffect(id.slice(3));
    if (effect) return { values: defaults(effect), repeat: 'reuse previous settings' };
    return effectArgs[id] ?? { params: 'optional native arguments' };
  }

  const registry = createRegistry(() => [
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
