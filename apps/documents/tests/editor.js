// The open document as the commands see it: the editor's own session and edits, without a screen.
import './setup.js';
import { CanvasEditor } from '../src/engine/canvas-editor.js';
import { validateCanvasLayout } from '../src/engine/canvas-text.js';
import { DocxPackage } from '../src/engine/docx.js';
import { TextDocument } from '../src/engine/model.js';
import { StorySession } from '../src/engine/story-session.js';
import { createDocumentsCommands } from '../src/commands.js';

export async function openEditor(blob) {
  const pkg = await DocxPackage.open(blob), { layoutOf } = await validateCanvasLayout(pkg);
  const body = new TextDocument(pkg.paragraphs, pkg.pageSettings, pkg.numbering, pkg.styles, pkg.tables, pkg.assets);
  body.comments = pkg.comments || [];
  const engine = Object.create(CanvasEditor.prototype), silent = () => {};
  Object.assign(engine, { session: new StorySession(body, pkg.pageStories), images: new Map(), readOnly: false, viewOnly: false, layoutModel: layoutOf, onChange: silent, onSelection: silent, onError: silent,
    ...Object.fromEntries(['finishComposition', 'revealCaret', 'focus', 'syncInput', 'paint'].map(name => [name, silent])), relayout() { this.layout = layoutOf(this.session.body); } });
  engine.session.settingsHost = { capture: () => pkg.settingsState(), restore: state => pkg.restoreSettings(state) };
  engine.relayout();
  const save = () => pkg.export(body.paragraphs, body.pageSettings, body.numbering, body.styles, body.tables, body.assets,
    Object.fromEntries(Object.entries(engine.pageStories?.stories || {}).filter(([, story]) => story.editable).map(([path, story]) => [path, story])), body.comments);
  return { engine, pkg, body, save };
}

/** The commands over files kept in memory: doc.build writes and opens one, `reopen` saves and opens it again. */
export function app() {
  const files = new Map();
  let open = null, tracking = false;
  const show = async (path, blob) => { files.set(path, blob); open = await openEditor(blob); };
  const registry = createDocumentsCommands({
    getEngine: () => open?.engine || null, getPackage: () => open.pkg, author: () => 'Ana', defaultPage: () => undefined,
    getEditorCommands: () => ({ isTracking: () => tracking, toggleTracking: () => { tracking = !tracking; open.body.trackChanges = tracking; open.body.revisionAuthor = 'Ana'; } }),
    loadImage: async path => { const bytes = files.get(path); if (!bytes) throw new Error('No such file.'); return new Blob([bytes]); },
    checkTarget: async (path, overwrite) => { if (files.has(path) && !overwrite) throw new Error(`${path} already exists.`); return path; },
    putDocument: show,
  });
  return { exec: registry.exec, commands: registry.commands, files, show, get open() { return open; }, reopen: async () => { open = await openEditor(await open.save()); } };
}
