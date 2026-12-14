import { deleteDraft, draftKey } from './drafts.js';

const directoryKey = 'tcu:channels';
const avatar = 'teamchat/avatar.jpg';
const historyPath = id => 'teamchat/channels/' + id + '.json';
const write = (path, data) => wandesk.fs.write(path, data, {
  overwrite: true, createMissingParents: true, dedupeName: false,
});

function named(name) {
  name = name.trim();
  if (!name) throw Error('Enter a name.');
  return { id: crypto.randomUUID(), name };
}

export class Store extends EventTarget {
  workspaces = [];
  messages = [];
  get channels() { return this.workspace.channels; }
  get prefs() { return this.user.prefs || {}; }
  get profile() { return this.user.profile; }
  get pins() { return this.messages.filter(m => m.pinned); }

  async loadMe() {
    this.user = await wandesk.kv.get('tcu:me') || {};
    if (!this.profile?.name) {
      const account = await wandesk.auth.getUser();
      this.user.profile = { ...this.profile, name: account?.username || 'Me' };
    }
    try {
      this.avatar = URL.createObjectURL(await wandesk.fs.read(avatar));
    } catch { /* A profile photo is optional. */ }
    this.workspaces = await wandesk.kv.get(directoryKey) || [];
    if (!this.workspaces.length) return this.createWorkspace('Personal');
    await this.openWorkspace(this.workspaces[0].id);
  }

  async updateProfile(patch) {
    const user = { ...this.user, profile: { ...this.profile, ...patch } };
    await wandesk.kv.set('tcu:me', user);
    this.user = user;
    this.changed();
  }

  async updateAvatar(blob) {
    await write(avatar, blob);
    if (this.avatar) URL.revokeObjectURL(this.avatar);
    this.avatar = URL.createObjectURL(blob);
    this.changed();
  }

  async createWorkspace(name) {
    const workspace = { ...named(name), channels: [named('general')] };
    await this.saveDirectory([...this.workspaces, workspace], workspace, workspace.channels[0]);
    return workspace;
  }

  async createChannel(name) {
    const channel = named(name);
    if (this.channels.some(c => c.name === channel.name)) throw Error('Channel already exists.');
    const workspace = { ...this.workspace, channels: [...this.channels, channel] };
    await this.saveDirectory(this.workspaces.map(w => w === this.workspace ? workspace : w), workspace, channel);
    return channel;
  }

  async saveDirectory(list, workspace, channel) {
    await write(historyPath(channel.id), '[]');
    await wandesk.kv.set(directoryKey, list);
    this.workspaces = list;
    this.select(workspace, channel, []);
  }

  async openWorkspace(id) {
    const workspace = this.workspaces.find(w => w.id === id);
    await this.openChannel(workspace.channels[0].id, workspace);
  }

  async openChannel(id, workspace = this.workspace) {
    const channel = workspace.channels.find(c => c.id === id);
    const file = await wandesk.fs.read(historyPath(channel.id));
    this.select(workspace, channel, JSON.parse(await file.text()));
  }

  select(workspace, channel, messages) {
    Object.assign(this, { workspace, channel, messages });
    this.changed();
  }

  changed() { this.dispatchEvent(new Event('change')); }

  async saveMessages(messages, channel, onSaved) {
    await write(historyPath(channel.id), JSON.stringify(messages));
    onSaved?.();
    if (channel === this.channel) {
      this.messages = messages;
      this.changed();
    }
  }

  async send(convId, { text = '', files = [], parent = null }) {
    const { workspace, channel, messages } = this;
    if (convId !== channel.id) throw Error('Open the channel first.');
    if (!text.trim() && !files.length) throw Error('Enter a message or attach a file.');
    const attachments = [];
    for (const file of files) {
      const path = 'teamchat/files/' + crypto.randomUUID() + '/' + file.name;
      await write(path, file);
      attachments.push({ path, name: file.name, size: file.size });
    }
    const message = { id: crypto.randomUUID(), text, attachments, parent, time: Date.now() };
    await this.saveMessages([...messages, message], channel,
      () => deleteDraft(draftKey(workspace.id, parent || convId)));
    return message;
  }

  thread(id) { return this.messages.filter(m => m.parent === id); }

  async togglePin(id) {
    await this.saveMessages(this.messages.map(m => m.id === id ? { ...m, pinned: !m.pinned } : m), this.channel);
  }

  async editMessage(id, text) {
    await this.saveMessages(this.messages.map(m => m.id === id ? { ...m, text } : m), this.channel);
  }

  async deleteMessage(id) {
    await this.saveMessages(this.messages.filter(m => m.id !== id && m.parent !== id), this.channel);
  }

  async archive() {
    const workspace = this.workspace;
    const channels = await Promise.all(workspace.channels.map(async channel => ({
      ...channel, messages: JSON.parse(await (await wandesk.fs.read(historyPath(channel.id))).text()),
    })));
    return write('teamchat/archives/' + workspace.id + '-' + Date.now() + '.json',
      JSON.stringify({ name: workspace.name, channels }, null, 2));
  }
}
