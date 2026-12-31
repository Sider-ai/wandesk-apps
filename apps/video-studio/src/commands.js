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

  // Loaded on first use: it brings the renderer and the exporter with it.
  let loaded = null;
  const assistant = (name) => async (args) => {
    loaded ||= import('./assistant.js').then((m) => m.createAssistant({ library, openProject, getEditor, current }));
    return (await loaded)[name](args);
  };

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
    { id: 'project.build', group: 'project', summary: 'Make a whole video in one call: clips, transitions, picture in picture, music, titles, captions, effects',
      args: { name: 'project name', ratio: '16:9, 9:16, 1:1, 4:5... or width and height; default: the first clip\'s shape', fps: '24, 25, 30, 50, 60', background: '#hex or "blur"', clips: '[{ file, from, to, duration, speed, volume, fadeIn, fadeOut, fit, transition... }] one after another', transition: 'between all clips: type or { type, duration }', overlays: '[{ file, start, width, place... }]', audio: '[{ file, start, end, volume, fadeIn, fadeOut, loop, duck }]', texts: '[{ text, start, end, preset, position, style, animate }]', captions: '[{ start, end, text }] or a .srt path', captionStyle: 'caption look', captionPosition: 'bottom, center, top', captionSize: 'px', effects: '[{ effect | filter | adjust, start, end }]', markers: '[{ time, name }]', replace: 'true: rebuild the open project' },
      run: assistant('build') },
    { id: 'project.read', group: 'project', summary: 'The open timeline: tracks, clips with ids and times, duration, warnings', args: {}, run: assistant('read') },
    { id: 'project.edit', group: 'project', summary: 'Change the open project in one undo step', args: { set: '[{ clip: id, ...fields to change }]', add: '{ at, clips, overlays, audio, texts, captions, effects }', remove: '[clip ids]', cut: '[[from, to]] timeline ranges to remove, closing the gap', split: '[times] to split the main track at', order: '[main clip ids in the new order]', settings: '{ ratio, width, height, fps, background }', name: 'new name' }, run: assistant('edit') },
    { id: 'project.check', group: 'project', summary: 'Show stills of the video on screen and measure brightness and sound', args: { times: 'optional [seconds], up to 16', sound: 'false to skip the sound' }, run: assistant('check') },
    { id: 'project.export', group: 'project', summary: 'Write the video, its sound, a still, captions or a project file to a path', args: { path: '/Videos/name.mp4 (.mov .webm .gif .wav .m4a .ogg .flac .png .jpg .srt .video-studio.zip)', resolution: 'pixels of the short side, default the project\'s', fps: 'default the project\'s', quality: 'small, balanced, high', mbps: 'exact bitrate instead of quality', from: 's', to: 's', at: 'moment of a still, s', width: 'gif width', overwrite: 'true to replace an existing file', wait: 'seconds to wait, default 40' }, run: assistant('exportTo') },
    { id: 'project.exportStatus', group: 'project', summary: 'Wait for the running export, or cancel it', args: { wait: 'seconds, default 40', cancel: 'true to stop' }, run: assistant('status') },
    { id: 'project.open', group: 'project', summary: 'Open a saved project or a .video-studio.zip file', args: { id: 'project ID', name: 'or its name', file: 'or a project file path' }, run: assistant('open') },
    { id: 'project.save', group: 'project', summary: 'Save the open project and its media', args: {}, run: assistant('save') },
    { id: 'media.import', group: 'media', summary: 'Bring files into the open project\'s media without placing them', args: { files: '[paths]' }, run: assistant('importMedia') },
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
    overview: () => registry.exec(getEditor() ? 'project.read' : 'project.list'),
  };
}
