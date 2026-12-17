import { createRegistry, shortcuts, toolCommands } from '../../../shared/tool-registry.mjs';
import { TOOLS, isEditTool } from './media/ai-tools.js';

function groupFor(name) {
  if (name.startsWith('get_') || name === 'list_media') return 'inspect';
  if (name === 'add_media_to_timeline') return 'timeline';
  if (!isEditTool(name)) return 'generate';
  if (['set_filter', 'add_effect', 'set_transition', 'set_animation', 'adjust_color', 'set_transform'].includes(name)) return 'effects';
  return 'timeline';
}

export function createCommands({ library, createProject, openProject, getEditor }) {
  function current() {
    const editor = getEditor();
    if (!editor || editor._disposed) throw new Error('Create or open a video project first');
    return editor;
  }

  async function tool(action, args = {}) {
    const res = await current()._aiToolRunner.run(action, args, null);
    if (typeof res === 'string') return { ok: true, content: res };
    return { ok: res?.ok !== false, content: typeof res?.content === 'string' ? res.content : JSON.stringify(res) };
  }

  const defs = toolCommands(TOOLS, groupFor, tool);
  defs.push(
    { id: 'project.list', group: 'project', summary: 'List saved video projects', args: {},
      run: async () => ({ projects: await library.listProjects() }) },
    { id: 'project.create', group: 'project', summary: 'Create and open a video project', args: { ratio: 'aspect ratio or original', files: 'optional File[]' },
      run: async ({ ratio, files }) => {
        const previous = getEditor();
        await createProject({ ratio }, files);
        if (previous === current()) throw new Error('Project creation cancelled');
        return { projectId: current().ctx.store.project.id };
      } },
    { id: 'project.open', group: 'project', summary: 'Open a saved video project', args: { id: 'project ID', files: 'optional File[]' },
      run: async ({ id, files }) => {
        if (!id) throw new Error('A project ID is required');
        await openProject(id, files);
        if (current().ctx.store.project.id !== id) throw new Error('Project did not open');
        return { projectId: id };
      } },
    { id: 'project.save', group: 'project', summary: 'Flush pending timeline changes', args: {}, run: async () => {
      const { saver } = current();
      await saver.save();
      if (saver.status === 'error') throw new Error('Could not save the project');
    } },
    { id: 'edit.undo', group: 'edit', summary: 'Undo a timeline edit', args: {}, run: () => { current().ctx.store.undo(); } },
    { id: 'edit.redo', group: 'edit', summary: 'Redo a timeline edit', args: {}, run: () => { current().ctx.store.redo(); } },
  );
  const registry = createRegistry(() => defs);
  const editor = getEditor();
  return {
    library, createProject, openProject, tool,
    ...(editor && { editor, ctx: editor.ctx, store: editor.ctx.store, runner: editor._aiToolRunner }),
    ...registry,
    ...shortcuts(registry, { saveToCloud: 'project.save', undo: 'edit.undo', redo: 'edit.redo' }),
    overview: () => registry.exec(getEditor() ? 'get_project' : 'project.list'),
  };
}
