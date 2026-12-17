import { createRegistry } from '../../../shared/command-registry.js';
import { baseProps, defaultLayer, tableKey } from './core/schema.js';

export function cadCommands(app) {
  function drawing() {
    if (!app.doc) throw new Error('Open a drawing or run project.new');
    return app.doc.drawing;
  }
  function overview() {
    const d = app.doc?.drawing;
    return { docName: app.doc?.name ?? 'Untitled', layers: d?.layers.size ?? 0,
      entities: d?.entities.size ?? 0, units: d?.header.units, layer: d?.header.clayer };
  }
  return createRegistry({
    overview, saveToCloud: () => app.save(), undo: () => app.undo(), redo: () => app.redo(),
  }, add => {
    add('project.new', 'Open a blank drawing in a new tab', {}, () => {
      app.newDrawing();
      return overview();
    });
    add('layer.list', 'List drawing layers', {}, () => ({ layers: structuredClone([...drawing().layers.values()]) }));
    add('layer.add', 'Create a drawing layer', { name: 'string' }, ({ name }) => {
      const d = drawing();
      if (typeof name !== 'string' || !name.trim() || tableKey(d.layers, name)) throw new Error('Expected a unique layer name');
      d.transaction('Add layer', () => d.setTable('layers', name, defaultLayer(name)));
      return { name };
    });
    add('layer.current', 'Set the current layer', { name: 'string' }, ({ name }) => {
      if (!drawing().layers.has(name)) throw new Error('Unknown layer');
      app.setCurrentLayer(name);
      return { layer: name };
    });
    for (const [type, fields] of Object.entries({
      line: ['x1', 'y1', 'x2', 'y2'], circle: ['cx', 'cy', 'r'],
      arc: ['cx', 'cy', 'r', 'start', 'end'], point: ['x', 'y'],
    })) {
      const args = Object.fromEntries(fields.map(f => [f, 'number']));
      add('draw.' + type, 'Draw a ' + type + ' in world coordinates', { ...args, layer: 'string?' }, input => {
        const d = drawing();
        const layer = input.layer ?? d.header.clayer;
        if (!d.layers.has(layer) || !d.layerEditable(layer)) throw new Error('Expected an editable layer');
        const entity = { ...baseProps(d.header), type, layer };
        for (const field of fields) {
          if (!Number.isFinite(input[field])) throw new Error('Expected a number for ' + field);
          entity[field] = input[field];
        }
        if (entity.r <= 0) throw new Error('Expected a positive radius');
        let entityId;
        d.transaction('Draw ' + type, () => { entityId = d.add(entity).id; });
        return { entityId };
      });
    }
    add('entity.list', 'Read up to 200 entities by layer or type', { layer: 'string?', type: 'string?' }, ({ layer, type }) => {
      const entities = [];
      for (const e of drawing().entities.values()) {
        if ((!layer || e.layer === layer) && (!type || e.type === type)) entities.push(e);
        if (entities.length === 200) break;
      }
      return { entities: structuredClone(entities) };
    });
    add('view.fit', 'Zoom to drawing extents', {}, () => {
      drawing();
      app.editor.zoomExtents();
    });
  });
}
