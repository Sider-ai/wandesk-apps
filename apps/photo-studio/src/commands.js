import { createRegistry } from '../../../shared/graphics-commands.js';

export function createCommands(api) {
  const tool = action => args => api.tool(action, args);
  const script = (method, ...keys) => async args => ({
    result: await api.script(method, null, ...keys.map(key => key ? args[key] : args)),
  });
  const layerInfo = async id => ({ layer: await api.script('layers.get', null, id) });
  // Photo operations that work on one layer return that layer.
  const onLayer = (label, run) => async args => layerInfo(await api.photo(label, (ops, host) => run(ops, args, host)));
  const e = api.editor;

  const layer = { name: 'string?', opacity: '0..100?' };
  const target = { id: 'layer ID' };
  const box = { x: 'px?', y: 'px?', width: 'px?', height: 'px?' };
  const text = {
    text: 'string', size: 'px?', color: '#rrggbb?', font: 'family?', bold: 'boolean?', italic: 'boolean?',
  };
  const above = { above: 'layer ID?' };

  return createRegistry(register => {
    // A misspelled argument is an error, not a silent default.
    const add = (id, summary, args, run) => register(id, summary, args, async given => {
      if (!given || typeof given !== 'object' || Array.isArray(given)) throw new Error(`${id} takes one object of arguments: ${JSON.stringify(args)}`);
      const unknown = Object.keys(given).filter(key => !Object.hasOwn(args, key));
      if (unknown.length) throw new Error(`${id} has no argument ${unknown.map(key => `"${key}"`).join(', ')}. It takes ${JSON.stringify(args)}`);
      const missing = Object.keys(args).filter(key => given[key] === undefined && !args[key].endsWith('?'));
      if (missing.length) throw new Error(`${id} needs ${missing.map(key => `"${key}"`).join(', ')}. It takes ${JSON.stringify(args)}`);
      return run(given);
    });

    add('file.open', 'Open an image, PSD or .photo project from the workspace', { path: 'workspace path' }, async args => {
      await api.photo('Open', ops => ops.openPath(e, args));
      return { document: await api.script('documents.active'), layers: await api.script('layers.list', null) };
    });
    add('file.new', 'Create an RGB document', {
      name: 'string?', width: 'px?', height: 'px?', resolution: 'ppi?', background: 'white|black|transparent|#rrggbb?',
    }, tool('new_document'));
    add('file.save', 'Save the editable document with its layers as .photo or .psd', { path: 'workspace path?' },
      args => api.photo('Save', ops => ops.savePath(e, args)));
    add('file.export', 'Write a flattened image; the extension of path decides the format', {
      path: 'workspace path?', quality: '2..100 percent?', scale: '0.01..16?', width: 'px?', height: 'px?', layer: 'layer ID?', trim: 'boolean?', overwrite: 'boolean?',
    }, args => api.photo('Export', (ops, host) => ops.exportPath(e, host, args)));
    add('file.overview', 'Describe the active document and selection', {}, api.overview);
    add('file.list', 'List open documents', {}, async () => ({ documents: await api.script('documents.list') }));
    add('file.activate', 'Switch to an open document', { id: 'document ID' }, async ({ id }) => ({ document: await api.script('documents.activate', id) }));
    add('edit.undo', 'Undo the last change', {}, api.undo);
    add('edit.redo', 'Redo the last undone change', {}, api.redo);

    add('view.capture', 'Return the picture itself, without the interface, to look at', { maxSize: '64..2048 px?', layer: 'layer ID?' },
      args => api.photo('Capture', ops => ops.capture(e, args)));
    add('view.stats', 'Measure average color, brightness and clipping', { layer: 'layer ID?' },
      args => api.photo('Measure', ops => ops.stats(e, args)));
    add('view.tool', 'Activate an editor tool', { tool: 'tool ID' }, ({ tool }) => {
      e.setTool(tool);
      if (e.tool !== tool) throw new Error(`Unknown tool: ${tool}`);
      return { tool };
    });
    add('view.zoom', 'Zoom around the viewport center', { zoom: 'positive ratio' }, ({ zoom }) => {
      if (!e.hasDocument || !Number.isFinite(zoom) || zoom <= 0) throw new Error('An open document and positive zoom are required');
      e.zoomAt(zoom);
      return { zoom: e.zoom };
    });

    add('canvas.fit', 'Crop to the proportions of an exact size and scale to it', { width: 'px', height: 'px', focusX: '0..1?', focusY: '0..1?' },
      args => api.photo('Fit Canvas', ops => ops.fit(e, args)));
    add('canvas.crop', 'Crop to a rectangle without scaling', { x: 'px?', y: 'px?', width: 'px', height: 'px' },
      args => api.photo('Crop', ops => ops.crop(e, args)));
    add('canvas.resize', 'Scale the whole document', { width: 'px?', height: 'px?' },
      args => api.photo('Image Size', ops => ops.resize(e, args)));
    add('canvas.gradient', 'Fill a new pixel layer, or an area of it, with a linear gradient', {
      ...layer, ...box, angle: 'degrees?', from: '#rrggbb[aa]?', to: '#rrggbb[aa]?', stops: '[{offset:0..1,color:"#rrggbb[aa]"}]?',
    }, tool('fill_gradient'));

    add('adjust.auto', 'Correct color or tone automatically with a Levels layer', { mode: 'color|tone|contrast?', ...layer, ...above },
      onLayer('Auto Adjust', (ops, args) => ops.autoAdjust(e, args)));
    add('adjust.add', 'Add an editable adjustment layer', { kind: 'adjustment kind', params: 'object?', ...layer, ...above },
      onLayer('Add Adjustment', (ops, args) => ops.addAdjustment(e, args)));
    add('adjust.set', 'Change some settings of an adjustment layer', { ...target, params: 'object' },
      onLayer('Edit Adjustment', (ops, args) => ops.setAdjustment(e, args)));
    add('filter.apply', 'Apply a filter to the pixels of a layer', { ...target, filter: 'filter ID', params: 'object?' },
      onLayer('Filter', (ops, args) => ops.filter(e, args)));

    add('insert.text', 'Add editable text', { ...layer, ...text, align: 'left|center|right?', x: 'px?', y: 'px?' }, tool('add_text_layer'));
    add('insert.rect', 'Add an editable rectangle', { ...layer, ...box, radius: 'px?', fill: '#rrggbb?' },
      onLayer('Add Rectangle', (ops, args) => ops.addShape(e, 'rect', args)));
    add('insert.ellipse', 'Add an editable ellipse', { ...layer, ...box, fill: '#rrggbb?' },
      onLayer('Add Ellipse', (ops, args) => ops.addShape(e, 'ellipse', args)));
    add('insert.image', 'Place an image file as a new layer', { path: 'workspace path', ...layer, ...box },
      onLayer('Place Image', (ops, args) => ops.placeImage(e, args)));

    add('layer.list', 'List layers with IDs, top to bottom', {}, script('layers.list'));
    add('layer.create', 'Create a layer', {
      ...layer, kind: 'pixel|text|group|fill?', color: '#rrggbb?', inside: 'group ID?', above: 'layer ID?',
    }, script('layers.create', null));
    add('layer.select', 'Select layers by ID', { ids: 'string[]' }, script('layers.select', 'ids'));
    add('layer.set', 'Rename, show, lock, clip or blend a layer, or move it by an offset', {
      ...target, ...layer, visible: 'boolean?', locked: 'boolean?', clipped: 'boolean?', blendMode: 'string?', dx: 'px?', dy: 'px?',
    }, tool('set_layer'));
    add('layer.place', 'Move or resize a layer to a position', { ...target, ...box },
      onLayer('Place Layer', (ops, args) => ops.placeLayer(e, args)));
    add('layer.duplicate', 'Copy a layer', target, script('layers.duplicate', 'id'));
    add('layer.remove', 'Delete a layer', target, tool('remove_layer'));
    add('arrange.move', 'Reorder a layer', { ...target, where: 'top|bottom|up|down|{above|below|inside: layer ID}' },
      script('layers.arrange', 'id', 'where'));
    add('format.style', 'Set layer effects', { ...target, style: 'object' }, script('layers.setStyle', 'id', 'style'));
    add('format.text', 'Update editable text', { ...target, ...text, text: 'string?' },
      async ({ id, ...options }) => ({ layer: await api.script('layers.setText', null, id, options) }));
    add('format.fill', 'Change the color of a shape or fill layer', { ...target, fill: '#rrggbb' },
      onLayer('Fill Color', (ops, args) => ops.setFill(e, args)));

    add('select.shape', 'Select a rectangle, ellipse or polygon', {
      type: 'rect|ellipse|polygon?', ...box, points: '[[x,y],...]?', op: 'replace|add|subtract|intersect?',
    }, async args => ({ bounds: await api.photo('Select', (ops, host) => ops.selectShape(e, host, args)) }));
    for (const what of ['subject', 'sky'])
      add('select.' + what, `Select the ${what} automatically`, {}, async () => ({ bounds: await api.photo('Select', (ops, host) => ops.selectAuto(e, host, what)) }));
    add('select.invert', 'Invert the selection', {}, script('selection.invert'));
    add('select.none', 'Clear the selection', {}, script('selection.clear'));
    add('mask.set', 'Hide parts of a layer with a mask, or change its mask', {
      ...target, action: 'selection|hide-selection|subject|invert|refine-edge|apply|remove',
    }, onLayer('Layer Mask', (ops, args, host) => ops.mask(e, host, args)));

    add('command.search', 'Find native editor commands', { query: 'string?', limit: '1..60?' }, tool('search_commands'));
    add('command.run', 'Run a native editor command', { id: 'native command ID', params: 'object?' }, async args => ({
      message: await api.photo(args.id, (ops, host) => ops.runNative(e, host, args)),
      document: (await api.overview()).content,
    }));
    add('command.script', 'Call a ScriptHost method', { method: 'string', args: 'array?' }, tool('script'));
  });
}
