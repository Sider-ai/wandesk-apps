import { createRegistry } from '../../../shared/tool-registry.mjs';
import { runTool, toolSpecs } from './ai-actions/tools';

const groups = {
  get_model: 'model', set_part: 'model', set_variables: 'model', set_rollback: 'model',
  get_sketch: 'sketch', create_sketch: 'sketch', edit_sketch: 'sketch',
  find_geometry: 'inspect', measure: 'inspect', mass_properties: 'inspect', calculate: 'inspect',
  set_view: 'view', capture_view: 'view', drawing: 'drawing', run_command: 'file',
};

export function createCommands(host, files) {
  function overview() {
    const { name, units, features } = host.store.doc;
    return { name, units, features: features.map(({ id, type, name }) => ({ id, type, name })) };
  }
  const saveToCloud = async () => ({ saved: await files.save() });
  async function history(id) {
    const changed = host.ui.runCommand(id);
    if (changed) await host.settle();
    return { changed };
  }
  const undo = () => history('undo');
  const redo = () => history('redo');
  const defs = [];
  function add(id, summary, args, run) {
    defs.push({ id, group: id.split('.')[0], summary, args, run });
  }
  add('model.overview', 'List part units and feature IDs.', {}, overview);
  add('file.save', 'Save the current part.', {}, saveToCloud);
  add('edit.undo', 'Undo the last edit.', {}, undo);
  add('edit.redo', 'Redo the last undone edit.', {}, redo);
  for (const { function: spec } of toolSpecs()) {
    const { name, description, parameters } = spec;
    const args = Object.fromEntries(Object.entries(parameters.properties).map(([key, schema]) =>
      [key, { ...schema, requiredArgument: parameters.required.includes(key) }]));
    add(`${groups[name] ?? 'feature'}.${name}`, description, args, async input => {
      const result = await runTool(host, name, input);
      if (!result.ok) throw new Error(result.content);
      return result;
    });
  }
  const registry = createRegistry(() => defs);

  return { overview, saveToCloud, undo, redo, ...registry };
}
