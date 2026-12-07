import { app } from '../app/app';
import { viewportUI } from './capture';
import { runTool } from './tools';

export function registerWandeskApp() {
  // 向 Wandesk 云桌面 AI 总线开放 3D 引擎原生建模工具（run_script / get_scene / api_help / set_view）
  (window as unknown as {
    __wandeskRegisterApp?: (id: string, fn: (action: string, args?: Record<string, unknown>) => Promise<unknown>) => void;
  }).__wandeskRegisterApp?.('3d', async (action, args = {}) => {
    const res = await runTool({ app, ui: viewportUI }, action, args);
    return { ok: res.ok, changed: Boolean(res.changed), content: res.content };
  });
}
