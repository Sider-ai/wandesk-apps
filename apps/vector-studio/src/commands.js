import { createRegistry } from '../../../shared/graphics-commands.js';
import { applyStyle } from './ops/paint-ops.js';

export function createCommands(api) {
  const { app } = api;
  const editor = () => {
    if (!app.editor) throw new Error('No active document');
    return app.editor;
  };
  const native = id => async () => {
    if (!app.commands.isEnabled(id)) throw new Error(`${id} is unavailable in the current state`);
    await app.commands.run(id, undefined, { throwOnError: true });
  };
  const undo = native('edit.undo');
  const redo = native('edit.redo');
  const registry = createRegistry(register => {
    // A misspelled argument is an error, not a silent default.
    const add = (id, summary, args, run) => register(id, summary, args, given => {
      if (!given || typeof given !== 'object' || Array.isArray(given)) throw new Error(`${id} takes one object of arguments: ${JSON.stringify(args)}`);
      const unknown = Object.keys(given).filter(key => !Object.hasOwn(args, key));
      if (unknown.length) throw new Error(`${id} has no argument ${unknown.map(key => `"${key}"`).join(', ')}. It takes ${JSON.stringify(args)}`);
      const missing = Object.keys(args).filter(key => given[key] === undefined && !args[key].endsWith('?'));
      if (missing.length) throw new Error(`${id} needs ${missing.map(key => `"${key}"`).join(', ')}. It takes ${JSON.stringify(args)}`);
      return run(given);
    });
    const box = { x: 'number?', y: 'number?', width: 'number?', height: 'number?' };
    add('file.overview', 'List open documents and first artboard sizes', {}, api.overview);
    add('file.new', 'Create a blank vector document', {
      name: 'string?', width: 'number?', height: 'number?', units: 'string?', artboards: 'positive integer?',
      colorMode: 'RGB|CMYK?', rasterResolution: 'ppi?',
    }, args => {
      for (const key of ['width', 'height', 'rasterResolution']) {
        const n = args[key];
        if (n !== undefined && (!Number.isFinite(n) || n <= 0)) throw new Error('Invalid ' + key);
      }
      if (args.artboards !== undefined && (!Number.isSafeInteger(args.artboards) || args.artboards < 1))
        throw new Error('Expected a positive artboard count');
      return api.newDocument(args);
    });
    add('file.importSvg', 'Open SVG markup as an editable document', { svgText: 'string', name: 'string?' },
      ({ svgText, name }) => api.importSvg(svgText, { name }));
    add('file.exportSvg', 'Return SVG markup', { selection: 'boolean?', artboard: 'zero-based index?', rect: '{x,y,w,h}?' },
      args => ({ svg: api.exportSvg(args) }));
    add('file.open', 'Open an SVG, AI or PDF file from the workspace', { path: 'workspace path' }, a => api.openFile(a.path));
    add('file.export', 'Write the artboard to a file; the extension of path decides the format', {
      path: 'workspace path (.svg .pdf .png .jpg .webp)?', artboard: 'zero-based index?', scale: 'pixels per point?', quality: '2..100 percent?', background: '#rrggbb|transparent?',
    }, api.exportFile);
    add('insert.svg', 'Place SVG artwork as a group', { svgText: 'string', ...box, name: 'string?' }, api.insertSvg);
    add('object.list', 'List objects with IDs, text and bounds in document units', {}, () => ({ objects: api.objects() }));
    add('object.place', 'Move or resize an object by its top left corner', { id: 'object ID', ...box }, api.placeObject);
    add('format.text', 'Replace the words of a text object', { id: 'object ID', text: 'string' }, api.setText);
    add('select.objects', 'Select objects by ID', { ids: 'string[]' }, a => api.select(a.ids));
    add('view.capture', 'Return the artwork as a picture to look at', { maxSize: '64..2048 px?', artboard: 'zero-based index?', id: 'object ID?' }, api.capture);
    add('edit.undo', 'Undo the last edit', {}, undo);
    add('edit.redo', 'Redo the last undone edit', {}, redo);
    for (const [id, summary, command = id] of [
      ['edit.duplicate', 'Duplicate selection'],
      ['edit.clear', 'Delete selection'],
      ['select.all', 'Select all editable artwork'],
      ['select.none', 'Deselect artwork'],
      ['layer.new', 'Add a layer above the active layer'],
      ['layer.moveSelection', 'Send selection to the active layer', 'object.sendToLayer'],
      ['arrange.group', 'Group selection', 'object.group'],
      ['arrange.ungroup', 'Ungroup selected groups', 'object.ungroup'],
      ['arrange.front', 'Bring selection to front', 'object.bringToFront'],
      ['arrange.back', 'Send selection to back', 'object.sendToBack'],
      ['view.fitArtboard', 'Fit the active artboard in the window'],
      ['view.zoomIn', 'Zoom in one step'],
      ['view.zoomOut', 'Zoom out one step'],
      ['view.outline', 'Toggle outline preview'],
    ]) add(id, summary, {}, native(command));

    add('layer.list', 'Inspect document layers', {}, () => ({
      active: editor().activeLayerId,
      layers: editor().doc.layers().map(({ id, name, hidden, locked }) => ({ id, name, hidden, locked })),
    }));
    add('canvas.artboards', 'List artboard positions and dimensions', {}, () => ({
      artboards: structuredClone(editor().doc.artboards),
    }));
    add('view.tool', 'Activate a drawing tool', { tool: 'tool ID' }, ({ tool }) => {
      if (!app.toolClasses.has(tool)) throw new Error(`Unknown tool: ${tool}`);
      app.setTool(tool);
      return { tool };
    });
    add('format.paint', 'Style selection and subsequent artwork', {
      fill: '#rrggbb|null?', stroke: '#rrggbb|null?', strokeWidth: 'number?', opacity: '0..1?',
    }, args => {
      const patch = {};
      for (const key of ['fill', 'stroke']) {
        const color = args[key];
        if (color === undefined) continue;
        if (color !== null && !/^#[a-f0-9]{6}$/i.test(color)) throw new Error('Expected #rrggbb or null');
        patch[key] = color === null ? null : { type: 'solid', color };
      }
      for (const key of ['opacity', 'strokeWidth']) {
        const n = args[key];
        if (n === undefined) continue;
        if (!Number.isFinite(n) || n < 0 || (key === 'opacity' && n > 1)) throw new Error('Invalid ' + key);
        patch[key] = n;
      }
      if (!Object.keys(patch).length) throw new Error('Supply at least one paint property');
      applyStyle(editor(), patch);
    });
    add('effect.set', 'Replace live effects on selected objects', { type: 'blur|feather|none', radius: 'px?' },
      ({ type, radius = 4 }) => {
        const ed = editor();
        const ids = ed.topSelection();
        if (!ids.length) throw new Error('Select artwork first');
        if (!['blur', 'feather', 'none'].includes(type) || !Number.isFinite(radius) || radius < 0)
          throw new Error('Invalid effect or radius');
        ed.doc.transact('Set Effect', () => {
          for (const id of ids) ed.doc.update(id, { effects: type === 'none' ? [] : [{ type, radius }] });
        });
      });
  });
  return { ...registry, undo, redo };
}
