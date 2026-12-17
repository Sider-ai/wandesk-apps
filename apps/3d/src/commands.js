import { createRegistry, shortcuts, toolCommands } from '../../../shared/tool-registry.mjs';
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
    { id: 'file.save', group: 'file', summary: 'Flush scene changes to Wandesk', args: {}, run: async () => {
      if (!await autosave()) throw new Error('Could not save the scene');
    } },
  );
  const registry = createRegistry(() => defs);
  return {
    ...registry,
    ...shortcuts(registry, { overview: 'get_scene', undo: 'edit.undo', redo: 'edit.redo', saveToCloud: 'file.save' }),
  };
}
