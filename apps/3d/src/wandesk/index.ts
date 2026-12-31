import { app } from '../app/app';
import { viewportUI } from './capture';
import { createCommands } from '../commands.js';
import { runTool, TOOLS } from './tools';
import { closeDialog } from '../scripting/dialog';

export function registerWandeskApp() {
  // 暴露 3D 引擎核心 app、视口与原生建模工具给 desktop_app_run
  const w = window as unknown as {
    wandesk?: { app?: { expose?: (api: Record<string, unknown>) => void } };
  };
  const commands = createCommands({ app, ui: viewportUI });
  const exec = commands.exec as (id: string, args?: Record<string, unknown>) => unknown;
  commands.exec = (id: string, args?: Record<string, unknown>) => {
    // the welcome screen would cover the work; it stays available under Help
    closeDialog('splash');
    return exec(id, args);
  };
  w.wandesk?.app?.expose?.({
    app,
    ui: viewportUI,
    ...commands,
    tools: TOOLS.map(t => t.name),
    async tool(action: string, args: Record<string, unknown> = {}) {
      const res = await runTool({ app, ui: viewportUI }, action, args);
      return { ok: res.ok, changed: Boolean(res.changed), content: res.content };
    },
  });
}
