// Batch Process and Diagnostics panels.

import '../styles/utility-panels.css';
import { batchPanel } from '../batch/panel.js';
import { diagnosticsPanel, DIAGNOSTICS } from '../diagnostics/panel.js';

export function installUtilityPanels(app) {
  app.registerPanel({ id: 'batch', title: 'Batch Process', create: batchPanel, near: ['files', 'favorites', 'media'] });
  app.registerPanel({ id: 'diagnostics', title: 'Diagnostics', create: diagnosticsPanel, near: ['properties'] });

  // Effects > Diagnostics items open the Diagnostics panel on that diagnostic
  // (scan, review, then repair) so each problem can be checked before it is
  // fixed; the effects stay available
  // in the Effects Rack and Favorites.
  for (const { id } of DIAGNOSTICS) {
    const cmd = app.commands.commands.get(`fx.${id}`);
    if (!cmd) continue;
    app.commands.register({
      ...cmd,
      repeatable: false,
      run: () => {
        app.dock.openPanel('diagnostics', { attention: true });
        app.dock.instance('diagnostics')?.select?.(id);
      },
    });
  }

  // 暴露 Audio Studio 核心对象与命令工具给 desktop_app_run
  window.wandesk?.app?.expose?.({
    app,
    commands: app.commands,
    tools: ['list_commands', 'run_command', 'get_state'],
    async tool(action, args = {}) {
      if (action === 'list_commands') {
        const q = String(args.query || '').trim().toLowerCase();
        const cmds = [...app.commands.commands.values()]
          .filter((c) => !q || `${c.id} ${c.title || ''} ${c.category || ''}`.toLowerCase().includes(q))
          .slice(0, 60)
          .map((c) => ({ id: c.id, title: c.title || c.id, category: c.category || '' }));
        return { ok: true, commands: cmds };
      }
      if (action === 'run_command') {
        const id = String(args.id || '').trim();
        const cmd = app.commands.commands.get(id);
        if (!cmd) throw new Error(`Unknown audio-studio command: ${id}`);
        await cmd.run(args.params);
        return { ok: true, executed: id };
      }
      if (action === 'get_state') {
        const doc = app.activeDocument || app.doc || null;
        return {
          ok: true,
          title: document.title,
          hasDocument: Boolean(doc),
          name: doc?.name || null,
          duration: doc?.duration ?? null,
          sampleRate: doc?.sampleRate ?? null,
        };
      }
      throw new Error(`Unknown audio-studio action: ${action}`);
    },
  });
}
