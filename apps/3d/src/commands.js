import { createRegistry, shortcuts, toolCommands } from '../../../shared/tool-registry.mjs';
import { openWandeskPath } from './io/desktop-files';
import { autosave } from './io/files';
import { runTool, TOOLS } from './wandesk/tools';

export function createCommands(host) {
  const defs = toolCommands(TOOLS, name => {
    if (name.endsWith('_view')) return 'view';
    return name.startsWith('get_') ? 'scene' : 'script';
  }, (name, args) => runTool(host, name, args));
  defs.push(
    { id: 'edit.undo', group: 'edit', summary: 'Undo a scene edit', args: {}, run: () => host.app.undoStep() },
    { id: 'edit.redo', group: 'edit', summary: 'Redo a scene edit', args: {}, run: () => host.app.redoStep() },
    { id: 'file.save', group: 'file', summary: 'Save the scene now and return its file path; name also renames the file', args: { name: { type: 'string', description: 'File name without folder, e.g. "Lakeside cafe"', required: false } }, run: async ({ name } = {}) => {
      const save = async () => {
        if (!await autosave()) throw new Error('Could not save the scene');
      };
      // a running autosave marks the scene as saved when it ends, so rename only after it
      await save();
      const file = String(name ?? '').replace(/\.blend$/i, '').replace(/[\\/:*?"<>|]/g, ' ').trim();
      if (file && openWandeskPath()?.split('/').pop() !== `${file}.blend`) {
        host.app.filename = `${file}.blend`;
        host.app.dirty = true;
        await save();
      }
      return { path: openWandeskPath() };
    } },
  );
  const registry = createRegistry(() => defs);
  return {
    ...registry,
    ...shortcuts(registry, { overview: 'get_scene', undo: 'edit.undo', redo: 'edit.redo', saveToCloud: 'file.save' }),
  };
}
