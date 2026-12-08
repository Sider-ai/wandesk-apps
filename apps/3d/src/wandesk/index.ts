import { app } from '../app/app';
import { viewportUI } from './capture';
import { runTool } from './tools';

export function registerWandeskApp() {
  // 暴露 3D 引擎核心 app、视口与原生建模工具给 desktop_app_run
  const w = window as unknown as {
    wandesk?: { app?: { expose?: (api: Record<string, unknown>) => void } };
  };
  w.wandesk?.app?.expose?.({
    app,
    ui: viewportUI,
    tools: ['run_script', 'get_scene', 'api_help', 'set_view'],
    async tool(action: string, args: Record<string, unknown> = {}) {
      const res = await runTool({ app, ui: viewportUI }, action, args);
      return { ok: res.ok, changed: Boolean(res.changed), content: res.content };
    },
  });
}
