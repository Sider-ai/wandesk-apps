import { createCommands } from '../commands.js';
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

  window.wandesk?.app?.expose?.(createCommands(app));
}
