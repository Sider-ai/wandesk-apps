import { createCommandRegistry } from '../../../shared/command-registry.js';
import { isEmptyDraft } from './lib/drafts.js';

export function createCommands(shortcuts) {
  const { ui, drafts, settings, compose } = shortcuts;
  const draft = id => {
    const item = drafts.get(id);
    if (!item) throw new Error('Unknown draft');
    return item;
  };
  const fields = { to: 'string?', cc: 'string?', subject: 'string?', body: 'plain text?' };
  const key = { draftId: 'string' };
  const save = async (item, patch) => {
    const next = { ...item };
    for (const name of Object.keys(fields)) {
      if (patch[name] === undefined) continue;
      if (typeof patch[name] !== 'string') throw new Error('Expected text for ' + name);
      next[name] = patch[name];
      if (name === 'body') next.html = '';
    }
    if (isEmptyDraft(next) || !drafts.save(next)) throw new Error('Empty draft or storage unavailable');
    await ui.draftsChanged();
    return { draftId: next.id };
  };
  return {
    ...shortcuts,
    overview: ui.overview,
    undo: ui.undo,
    ...createCommandRegistry(add => {
      add('project.overview', 'Inspect mailbox folders and draft count', {}, ui.overview);
      add('mail.compose', 'Open a prefilled composer without sending', fields, args => {
        compose(args);
      });
      add('mail.refresh', 'Refresh the inbox', {}, () => ui.refreshInbox());
      add('mail.open', 'Find a message by notification ID', { messageId: 'string' }, async ({ messageId }) => {
        if (!messageId) throw new Error('Missing messageId');
        await ui.openMessage(messageId);
      });
      add('mail.list', 'List visible conversations', {}, () => ({ conversations: ui.conversations() }));
      add(
        'mail.file',
        'Move a visible conversation outside search',
        { messageId: 'string', action: 'archive|trash|restore|unsnooze' },
        ({ messageId, action }) => ui.fileConversation(messageId, action),
      );
      add('view.folder', 'Open a mailbox folder', { folder: 'string' }, async ({ folder }) => {
        await ui.openFolder(folder);
      });
      add('view.search', 'Search mail or clear with empty text', { query: 'string' }, async ({ query = '' }) => {
        await ui.search(query);
        return { conversations: ui.conversations() };
      });
      add('history.undo', 'Undo the latest message move', {}, ui.undo);
      add('draft.list', 'List saved drafts newest first', {}, () => ({ drafts: drafts.list() }));
      add('draft.get', 'Read a draft', key, ({ draftId }) => ({ draft: draft(draftId) }));
      add('draft.create', 'Save a new text draft', fields, args => save({ id: crypto.randomUUID() }, args));
      add('draft.update', 'Patch draft fields, replacing formatting when body changes', { ...key, ...fields }, args =>
        save(draft(args.draftId), args),
      );
      add('draft.open', 'Resume a saved draft in the composer', key, ({ draftId }) => {
        ui.openDraft(draft(draftId));
      });
      add('draft.delete', 'Discard a draft and its attachments', key, async ({ draftId }) => {
        ui.discardOpenDraft(draft(draftId).id);
        if (!drafts.remove(draftId)) throw new Error('Could not discard draft');
        await ui.draftsChanged();
      });
      add('settings.get', 'Read composition and reading preferences', {}, () => ({
        signature: settings.get('signature', ''),
        undoSend: settings.get('undoSend', 5),
        autoAdvance: settings.get('autoAdvance', false),
        density: settings.get('density', 'default'),
      }));
      add(
        'settings.update',
        'Change a composition or reading preference',
        { name: 'signature|undoSend|autoAdvance', value: 'string|seconds|boolean' },
        ({ name, value }) => {
          const valid =
            (name === 'signature' && typeof value === 'string') ||
            (name === 'undoSend' && [0, 5, 10, 20, 30].includes(value)) ||
            (name === 'autoAdvance' && typeof value === 'boolean');
          if (!valid || !settings.set(name, value)) throw new Error('Invalid preference or storage unavailable');
        },
      );
      add('notifications.status', 'Check mail notifications', {}, async () => ({ enabled: await ui.notificationsOn() }));
      add('notifications.enable', 'Request mail notifications', {}, async () => ({
        enabled: await ui.enableNotifications(),
      }));
    }),
  };
}
