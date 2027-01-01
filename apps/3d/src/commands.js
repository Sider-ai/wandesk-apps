import { createRegistry, shortcuts, toolCommands } from '../../../shared/tool-registry.mjs';
import { runTool, TOOLS } from './wandesk/tools';
import { sceneCommands } from './wandesk/scene/commands';
import { fileCommands } from './wandesk/scene/files';

export function createCommands(host) {
  const defs = toolCommands(TOOLS, name => {
    if (name.endsWith('_view')) return 'view';
    return name.startsWith('get_') ? 'scene' : 'script';
  }, (name, args) => runTool(host, name, args));
  defs.push(
    { id: 'edit.undo', group: 'edit', summary: 'Undo a scene edit', args: {}, run: () => host.app.undoStep() },
    { id: 'edit.redo', group: 'edit', summary: 'Redo a scene edit', args: {}, run: () => host.app.redoStep() },
    ...sceneCommands(host),
    ...fileCommands(host),
  );
  const registry = createRegistry(() => defs);
  return {
    ...registry,
    ...shortcuts(registry, { overview: 'get_scene', undo: 'edit.undo', redo: 'edit.redo', saveToCloud: 'file.save' }),
  };
}
