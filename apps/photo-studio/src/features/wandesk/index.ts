import type { Editor } from '../../editor';

export function installWandesk(e: Editor) {
  // 暴露 Photo Studio 编辑器核心对象与命令工具给 desktop_app_run
  const w = window as unknown as {
    wandesk?: { app?: { expose?: (api: Record<string, unknown>) => void } };
  };
  w.wandesk?.app?.expose?.({
    editor: e,
    tools: ['get_document', 'search_commands', 'run_command'],
    async tool(action: string, args: Record<string, unknown> = {}) {
      if (action === 'get_document') {
        const { describeDocument } = await import('./describe');
        return { ok: true, content: describeDocument(e) };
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
      if (action === 'run_command') {
        const id = String(args.id || '').trim();
        if (!id) throw new Error('command id is required');
        const { findCommand } = await import('../../app/registry');
        const cmd = findCommand(id);
        if (!cmd) throw new Error(`Unknown command: ${id}`);
        await cmd.run(e, args.params);
        const { describeDocument } = await import('./describe');
        return { ok: true, executed: id, document: describeDocument(e) };
      }
      throw new Error(`Unknown photo-studio action: ${action}`);
    },
  });
}
