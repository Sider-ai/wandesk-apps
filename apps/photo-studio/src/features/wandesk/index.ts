import { createCommands } from '../../commands.js';
import type { Editor } from '../../editor';
import type { ScriptUI } from '../scripting/host';

const HEADLESS_UI: ScriptUI = {
  alert: async () => {},
  confirm: async () => true,
  prompt: async () => null,
  form: async () => null,
  progress: () => {},
  openFiles: async () => [],
  saveFiles: async () => true,
};

function drawCanvasPixels(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): { width: number; height: number; data: Uint8ClampedArray } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  paint(ctx, width, height);
  const img = ctx.getImageData(0, 0, width, height);
  return { width, height, data: img.data };
}

export function installWandesk(e: Editor) {
  const w = window as unknown as {
    wandesk?: { app?: { expose?: (api: Record<string, unknown>) => void } };
  };

  async function withHost<T>(label: string, fn: (host: import('../scripting/host').ScriptHost) => Promise<T>): Promise<T> {
    const { ScriptHost } = await import('../scripting/host');
    const host = new ScriptHost(e, HEADLESS_UI, label);
    try {
      return await fn(host);
    } finally {
      host.finish(label);
    }
  }

  const api = {
    overview: () => api.tool('get_document'),
    undo: () => api.script('documents.undo', null),
    redo: () => api.script('documents.redo', null),
    saveToCloud: (path?: string) => api.photo('Export', (ops, host) => ops.exportPath(e, host, { path })),
    /** Run one of the photo operations as a single undo step. */
    photo<T>(label: string, run: (ops: typeof import('./photo-ops'), host: import('../scripting/host').ScriptHost) => T | Promise<T>): Promise<T> {
      return withHost(label, async (host) => run(await import('./photo-ops'), host));
    },
    editor: e,
    tools: [
      'get_document',
      'new_document',
      'fill_gradient',
      'add_text_layer',
      'set_layer',
      'remove_layer',
      'script',
      'search_commands',
    ],
    async script(method: string, ...args: unknown[]) {
      return withHost(`AI: ${method}`, (host) => host.call(method, args));
    },
    async tool(action: string, args: Record<string, unknown> = {}) {
      if (action === 'get_document') {
        const { describeDocument } = await import('./describe');
        return { ok: true, content: describeDocument(e) };
      }

      if (action === 'new_document') {
        const doc = await withHost('New Document', (host) =>
          host.call('documents.create', [
            {
              name: args.name ?? 'Untitled',
              width: Number(args.width || 1200),
              height: Number(args.height || 800),
              background: args.background ?? 'white',
              resolution: args.resolution !== undefined ? Number(args.resolution) : 72,
            },
          ]),
        );
        return { ok: true, document: doc };
      }

      if (action === 'fill_gradient') {
        if (!e.hasDocument) throw new Error('No open document. Call new_document first.');
        const x = Math.round(Number(args.x ?? 0));
        const y = Math.round(Number(args.y ?? 0));
        const width = Math.round(Number(args.width ?? e.doc.width));
        const height = Math.round(Number(args.height ?? e.doc.height));
        const angleDeg = Number(args.angle ?? 135);
        const rad = (angleDeg * Math.PI) / 180;
        const stops = Array.isArray(args.stops) && args.stops.length >= 2
          ? args.stops
          : [
              { offset: 0, color: String(args.from || '#0b1b3a') },
              { offset: 1, color: String(args.to || '#1d4ed8') },
            ];
        const pixels = drawCanvasPixels(width, height, (ctx, cw, ch) => {
          const cx = cw / 2;
          const cy = ch / 2;
          // The end colors land on the corners (or edges) the angle points at.
          const len = (Math.abs(Math.cos(rad)) * cw + Math.abs(Math.sin(rad)) * ch) / 2;
          const dx = Math.cos(rad) * len;
          const dy = Math.sin(rad) * len;
          const g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
          for (const st of stops as Array<{ offset?: number; color?: string }>) {
            g.addColorStop(Math.max(0, Math.min(1, Number(st.offset ?? 0))), String(st.color || '#000000'));
          }
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, cw, ch);
        });
        const layer = await withHost('Fill Gradient', async (host) => {
          const created = (await host.call('layers.create', [
            null,
            {
              kind: 'pixel',
              name: args.name ?? 'Gradient Background',
              opacity: args.opacity !== undefined ? Number(args.opacity) : 100,
            },
          ])) as { id: string };
          await host.call('layers.setPixels', [null, created.id, { ...pixels, x, y }]);
          return host.call('layers.get', [null, created.id]);
        });
        return { ok: true, layer };
      }

      if (action === 'add_text_layer') {
        if (!e.hasDocument) throw new Error('No open document. Call new_document first.');
        const layer = await withHost('Add Text Layer', (host) =>
          host.call('layers.create', [
            null,
            {
              kind: 'text',
              name: args.name,
              text: String(args.text ?? 'Text'),
              size: args.size !== undefined ? Number(args.size) : 64,
              color: args.color ?? '#ffffff',
              font: args.font,
              bold: args.bold === true,
              italic: args.italic === true,
              align: args.align ?? 'center',
              x: args.x !== undefined ? Number(args.x) : undefined,
              y: args.y !== undefined ? Number(args.y) : undefined,
              opacity: args.opacity !== undefined ? Number(args.opacity) : 100,
            },
          ]),
        );
        return { ok: true, layer };
      }

      if (action === 'set_layer') {
        const id = String(args.id || '');
        if (!id) throw new Error('layer id is required');
        const res = await withHost('Update Layer', async (host) => {
          const { id: _id, dx, dy, ...props } = args;
          if (Object.keys(props).length > 0) {
            await host.call('layers.set', [null, id, props]);
          }
          if (dx !== undefined || dy !== undefined) {
            await host.call('layers.translate', [null, id, Number(dx || 0), Number(dy || 0)]);
          }
          return host.call('layers.get', [null, id]);
        });
        return { ok: true, layer: res };
      }

      if (action === 'remove_layer') {
        const id = String(args.id || '');
        if (!id) throw new Error('layer id is required');
        await withHost('Remove Layer', (host) => host.call('layers.remove', [null, id]));
        return { ok: true, removed: id };
      }

      if (action === 'script') {
        const method = String(args.method || '');
        if (!method) throw new Error('method is required');
        const callArgs = Array.isArray(args.args) ? args.args : [];
        const result = await withHost(`Script: ${method}`, (host) => host.call(method, callArgs));
        return { ok: true, result };
      }

      if (action === 'search_commands') {
        const { commands } = await import('../../app/registry');
        const q = String(args.query || '').trim().toLowerCase();
        const limit = Math.min(60, Math.max(1, Number(args.limit || 25)));
        const hits = [...commands.values()]
          .filter((c) => !q || `${c.id} ${c.label || ''} ${c.description || ''}`.toLowerCase().includes(q))
          .slice(0, limit);
        return {
          ok: true,
          commands: hits.map((h) => ({ id: h.id, label: h.label, description: h.description || '' })),
        };
      }

      throw new Error(`Unknown photo-studio action: ${action}`);
    },
  };
  w.wandesk?.app?.expose?.({ ...api, ...createCommands(api) });
}
