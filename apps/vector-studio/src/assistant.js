/** What the desktop assistant's commands (commands.js) do to the open document. */
import { svgToDocument, svgToNodes } from './features/io/svg-import.js';
import { placeImported } from './features/io/place.js';
import { editorSVG } from './features/io/svg-export.js';
import { nodeBounds, visualBounds, transformNodes } from './model/geometry.js';
import { setTextContent } from './features/perspective/ops.js';
import { toUnit, fromUnit } from './lib/units.js';

const FORMATS = { svg: 'svg', pdf: 'pdf', png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp' };
const round = (v) => Math.round(v * 100) / 100;

/** Workspace path, with or without the leading slash. */
function filePath(path, example) {
  if (typeof path !== 'string' || !path.trim()) throw new Error(`path is required, for example "${example}"`);
  return '/' + path.trim().replace(/^\/+/, '');
}

export function assistantApi(app) {
  const current = () => {
    if (!app.editor) throw new Error('No active document. Use file.importSvg, file.open { path } or file.new first.');
    return app.editor;
  };
  const board = (editor, index = editor.activeArtboard) => editor.artboard(index) ?? (() => { throw new Error(`There is no artboard ${index}. Indices start at 0.`); })();
  const unitOf = (editor) => editor.doc.root.units || 'pt';
  const node = (editor, id) => editor.doc.get(id) ?? (() => { throw new Error(`No object has the ID "${id}". Read IDs from object.list.`); })();

  /** A box in the document's unit, measured from the artboard's top left corner. */
  function box(editor, b) {
    const a = board(editor);
    const u = unitOf(editor);
    return { x: round(toUnit(b.x - a.x, u)), y: round(toUnit(b.y - a.y, u)), width: round(toUnit(b.w, u)), height: round(toUnit(b.h, u)) };
  }
  /** Objects with their place on the artboard; groups list their own objects. */
  function objects(editor = current()) {
    const out = [];
    const a = board(editor);
    const visit = (id, parent) => {
      const n = editor.doc.get(id);
      if (!n || n.hidden) return;
      const b = nodeBounds(editor.doc, n);
      const v = visualBounds(editor.doc, n) ?? b;
      if (n.type !== 'layer' && b) {
        out.push({
          id: n.id,
          type: n.type,
          ...(n.name ? { name: n.name } : {}),
          ...(parent ? { group: parent } : {}),
          ...(n.type === 'text' ? { text: n.text, font: n.char.fontFamily } : {}),
          ...box(editor, b),
          ...(v.x < a.x - 0.5 || v.y < a.y - 0.5 || v.x + v.w > a.x + a.w + 0.5 || v.y + v.h > a.y + a.h + 0.5 ? { outside: true } : {}),
        });
      }
      if (n.type === 'group' || n.type === 'layer') for (const c of n.children) visit(c, n.type === 'group' ? n.id : null);
    };
    for (const id of editor.doc.root.children) visit(id, null);
    return out;
  }
  const describe = (editor) => {
    const a = board(editor, 0);
    const u = unitOf(editor);
    return { name: editor.doc.name, width: round(toUnit(a.w, u)), height: round(toUnit(a.h, u)), unit: u, artboards: editor.doc.artboards.length, layers: editor.doc.layers().length };
  };
  const shown = (editor) => {
    editor.fitArtboard();
    app.views.get(editor)?.invalidate?.();
  };

  const api = {
    app,
    objects,
    overview: () => ({ openDocuments: app.editors.map(describe), active: app.editor ? describe(app.editor) : null }),
    newDocument: (opts = {}) => describe(app.newDocument(opts)),
    importSvg(svgText, { name = 'Untitled' } = {}) {
      if (typeof svgText !== 'string' || !svgText.trim()) throw new Error('svgText is required');
      const doc = svgToDocument(svgText, { name });
      const editor = app.addDocument(doc);
      shown(editor);
      const list = objects(editor);
      const outside = list.filter((o) => o.outside);
      return {
        ...describe(editor),
        objects: list.length,
        ...(outside.length ? { outside } : {}),
        ...(doc.importWarnings?.length ? { warnings: doc.importWarnings } : {}),
      };
    },
    /** Place artwork by its top left corner; one given side keeps the proportions. */
    insertSvg({ svgText, x, y, width, height, name }) {
      const editor = current();
      const placed = svgToNodes(svgText);
      // One step to undo.
      return editor.doc.transact('Place', () => {
        const id = placeImported(app, editor, placed, { name });
        if (!id) throw new Error('The SVG has no visible artwork, or the active layer is locked.');
        return api.placeObject({ id, x, y, width, height });
      });
    },
    placeObject({ id, x, y, width, height }) {
      const editor = current();
      const { doc } = editor;
      const b = nodeBounds(doc, node(editor, id));
      const a = board(editor);
      const u = unitOf(editor);
      for (const [key, v] of Object.entries({ x, y, width, height }))
        if (v !== undefined && (!Number.isFinite(v) || (/th$|ht$/.test(key) && v <= 0))) throw new Error(`Invalid ${key}`);
      const w = width !== undefined ? fromUnit(width, u) : height !== undefined ? (b.w * fromUnit(height, u)) / b.h : b.w;
      const h = height !== undefined ? fromUnit(height, u) : (b.h * w) / b.w;
      const left = x !== undefined ? a.x + fromUnit(x, u) : b.x;
      const top = y !== undefined ? a.y + fromUnit(y, u) : b.y;
      const sx = b.w ? w / b.w : 1;
      const sy = b.h ? h / b.h : 1;
      doc.transact('Place Object', () => transformNodes(doc, [id], [sx, 0, 0, sy, left - b.x * sx, top - b.y * sy]));
      return { object: objects(editor).find((o) => o.id === id) };
    },
    setText({ id, text }) {
      const editor = current();
      if (node(editor, id).type !== 'text') throw new Error(`"${id}" is not a text object`);
      editor.doc.transact('Edit Text', () => setTextContent(editor.doc, id, text));
      return { object: objects(editor).find((o) => o.id === id) };
    },
    select(ids) {
      const editor = current();
      editor.select(ids.map((id) => node(editor, id).id));
    },
    exportSvg: (opts = {}) => editorSVG(current(), opts),
    async openFile(path) {
      const target = filePath(path, '/Pictures/logo.svg');
      let blob;
      try {
        blob = await window.wandesk.fs.read(target);
      } catch (error) {
        throw new Error(`Cannot read ${target}: ${error?.message || error}. Use the full workspace path, such as "/Pictures/logo.svg"`);
      }
      const editor = await app.files.service.openPath(target, { item: { read: async () => blob } });
      if (!editor) throw new Error(`${target} could not be opened`);
      return describe(editor);
    },
    /** Write the active artboard to a file; the extension decides the format. */
    async exportFile({ path, artboard, scale, quality, background }) {
      const editor = current();
      const target = filePath(path ?? `/Pictures/${(editor.doc.name || 'design').replace(/\.svg$/i, '')}.svg`, '/Pictures/logo.svg');
      const format = FORMATS[/\.([^./]+)$/.exec(target)?.[1].toLowerCase()];
      if (!format) throw new Error(`"${target}" needs an extension: ${Object.keys(FORMATS).map((x) => '.' + x).join(', ')}`);
      const region = { artboard: artboard ?? editor.activeArtboard };
      board(editor, region.artboard);
      if (quality !== undefined && !(quality > 0 && quality <= 100)) throw new Error('quality must be a percentage up to 100');
      const { renderFile } = await import('./features/io/jobs.js');
      const blob = await renderFile(app, editor, format, region, { scale: scale ?? (format === 'svg' || format === 'pdf' ? undefined : 2), background, ...(quality !== undefined ? { quality: quality <= 1 ? quality : quality / 100 } : {}) });
      const written = await window.wandesk.fs.write(target, blob, { overwrite: true, createMissingParents: true });
      return { path: written?.path || target, bytes: blob.size };
    },
    saveToCloud: (path) => api.exportFile({ path }),
    /** The artwork as a picture, for the assistant to look at. */
    async capture({ maxSize = 1024, artboard, id } = {}) {
      const editor = current();
      const rect = id !== undefined ? visualBounds(editor.doc, node(editor, id)) : board(editor, artboard);
      const size = Math.min(2048, Math.max(64, Number(maxSize) || 1024));
      const { renderRegion } = await import('./features/io/raster.js');
      const canvas = await renderRegion(editor.doc, { x: rect.x, y: rect.y, w: rect.w, h: rect.h }, { scale: size / Math.max(rect.w, rect.h), background: '#ffffff' });
      const blob = canvas.convertToBlob ? await canvas.convertToBlob({ type: 'image/png' }) : await new Promise((r) => canvas.toBlob(r, 'image/png'));
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      return { dataUrl, width: canvas.width, height: canvas.height };
    },
  };
  return api;
}
