import { createCommandRegistry } from '../../../shared/command-registry.js';

export function createCommands({ store }, show) {
  const overview = () => ({
    workspace: store.workspace, channel: store.channel, profile: store.profile,
    messages: store.messages.length, pins: store.pins.length,
  });
  function find(items, id) {
    const item = items.find(x => x.id === id);
    if (!item) throw Error('Unknown ID: ' + id);
    return item;
  }
  function root(id) {
    const message = find(store.messages, id);
    if (message.parent) throw Error('Use the root message ID');
    return message;
  }
  const target = { messageId: 'string' };
  const registry = createCommandRegistry(add => {
    add('workspace.overview', 'Inspect active workspace and channel', {}, overview);
    add('workspace.list', 'List workspaces and channels', {}, () => ({ workspaces: store.workspaces }));
    add('workspace.create', 'Create workspace and open general', { name: 'string' },
      async ({ name }) => ({ workspace: await store.createWorkspace(name) }));
    add('workspace.open', 'Open first channel of workspace', { workspaceId: 'string' }, async ({ workspaceId }) => {
      await store.openWorkspace(find(store.workspaces, workspaceId).id);
      return overview();
    });
    add('channel.list', 'List active workspace channels', {}, () => ({ channels: store.channels }));
    add('channel.create', 'Create and open channel', { name: 'string' },
      async ({ name }) => ({ channel: await store.createChannel(name) }));
    add('channel.open', 'Switch channel in current workspace', { channelId: 'string' }, async ({ channelId }) => {
      await store.openChannel(find(store.channels, channelId).id);
      return overview();
    });
    add('message.list', 'Search current channel including replies', { query: 'string?' },
      ({ query = '' }) => ({ messages: store.messages.filter(m => m.text.toLowerCase().includes(query.toLowerCase())) }));
    add('message.send', 'Send a message or reply in the open channel',
      { text: 'string', parent: 'root message ID?', files: 'File[]?', channelId: 'active ID?' },
      async ({ text, parent = null, files, channelId = store.channel.id }) => {
        if (parent !== null) root(parent);
        return { message: await store.send(channelId, { text, parent, files }) };
      });
    add('message.edit', 'Replace message text', { ...target, text: 'string' }, async ({ messageId, text }) => {
      if (!text?.trim()) throw Error('Enter message text');
      await store.editMessage(find(store.messages, messageId).id, text);
    });
    add('message.togglePin', 'Pin or unpin message', target, async ({ messageId }) => {
      const message = find(store.messages, messageId);
      await store.togglePin(messageId);
      return { pinned: !message.pinned };
    });
    add('message.delete', 'Delete message and replies', target, async ({ messageId }) => {
      await store.deleteMessage(find(store.messages, messageId).id);
    });
    add('thread.get', 'Read root message and replies', target,
      ({ messageId }) => ({ message: root(messageId), replies: store.thread(messageId) }));
    add('view.thread', 'Show thread and reply composer', target, ({ messageId }) => show(root(messageId).id, false));
    add('view.pins', 'Show pinned messages', {}, () => {
      show(null, true);
      return { messages: store.pins };
    });
    add('view.channel', 'Close thread or pins', {}, () => show(null, false));
    add('profile.get', 'Read profile', {}, () => ({ profile: store.profile }));
    add('profile.update', 'Change display name', { name: 'string' }, async ({ name }) => {
      if (!name?.trim()) throw Error('Enter a name');
      await store.updateProfile({ name: name.trim() });
      return { profile: store.profile };
    });
    add('export.workspace', 'Write workspace JSON to teamchat/archives', {}, async () => { await store.archive(); });
  });
  return { overview, ...registry };
}
