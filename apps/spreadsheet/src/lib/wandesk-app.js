import { runTool } from '../core/aitools.js';

export function registerWandeskApp(wb, env) {
  let aiSheet = null;
  const withSheet = (sheetId) => Object.assign(Object.create(env), { sheetId });
  const aiEnv = withSheet(() => (aiSheet != null && wb.sheet(aiSheet) ? aiSheet : env.sheetId()));
  const runPinned = async (name, args, control) => {
    const live = env.sheetId();
    let pinned = null;
    const toolEnv = withSheet(() => pinned ?? (env.sheetId() !== live ? env.sheetId() : aiEnv.sheetId()));
    toolEnv.stopped = () => !!control?.stopped?.();
    toolEnv.waiting = (note) => control?.waiting?.(note);
    const pending = runTool(wb, name, args, toolEnv);
    if (typeof pending?.then === 'function') pinned = toolEnv.sheetId();
    const result = await pending;
    if (pinned == null && (env.sheetId() !== live || (result.ok && (name === 'select_range' || (name === 'manage_sheet' && args?.action === 'activate'))))) aiSheet = env.sheetId();
    return result;
  };

  // 向 Wandesk 云桌面 AI 总线开放原生 43 个电子表格引擎工具（含公式、图表、透视表、条件格式与实时重算）
  window.__wandeskRegisterApp?.('spreadsheet', async (action, args = {}) => {
    if (action === 'get_overview') {
      return {
        activeSheet: wb.sheet(aiEnv.sheetId())?.name,
        sheets: wb.sheets.map((s) => ({ id: s.id, name: s.name })),
      };
    }
    const res = await runPinned(action, args, null);
    return {
      ok: res?.ok !== false,
      changed: Boolean(res?.changed),
      content: typeof res?.content === 'string' ? res.content : String(res?.content ?? ''),
    };
  });
}
