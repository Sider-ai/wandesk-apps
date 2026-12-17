import { createRegistry } from '../../../shared/tool-registry.mjs';
import { METHODS, request, folder } from './core/model.js';

export function createCommands(app) {
  const { ws, sync, shared } = app;
  const listCollections = () => ws.collections;
  const listEnvironments = () => ws.environments;
  const listHistory = () => ws.history.slice(0, 50);
  function overview() {
    return {
      collections: ws.collections.map(c => ({ id: c.id, name: c.name, items: c.items.length })),
      environments: ws.environments.map(({ id, name }) => ({ id, name })),
      activeEnvId: app.environmentId || null,
      historyCount: ws.history.length,
    };
  }
  async function saveToCloud() {
    await ws.flushWrites();
    await Promise.all([sync?.flush(), shared?.flush()]);
    return { saved: !!sync && sync.status === 'synced' && !shared?.pending, status: sync?.status ?? 'offline' };
  }
  const defs = [];
  function add(id, summary, args, run) {
    defs.push({ id, group: id.split('.')[0], summary, args, run });
  }
  add('workspace.overview', 'List workspace names, IDs and history count.', {}, overview);
  add('workspace.save', 'Flush saved workspace changes to cloud storage.', {}, saveToCloud);
  add('collection.list', 'List collections including saved requests.', {}, () => ({ collections: structuredClone(listCollections()) }));
  add('collection.create', 'Create a collection.', { name: 'string?' }, async ({ name }) => {
    const c = await ws.addCollection(name === undefined ? {} : { name });
    return { collectionId: c.id };
  });
  const parent = { collectionId: 'string', parentId: 'optional folder ID', name: 'string?' };
  add('collection.folder', 'Create a folder in a collection.', parent, async ({ collectionId, parentId, name = 'New Folder' }) => {
    const item = folder({ name });
    await ws.addItem(collectionId, parentId ?? collectionId, item);
    return { folderId: item.id };
  });
  add('request.create', 'Save an HTTP request without sending it.', {
    ...parent, method: METHODS.join('|'), url: 'string', params: 'key/value pairs?', headers: 'key/value pairs?',
    body: 'body object?', auth: 'auth object?', settings: 'request settings?',
  }, async ({ collectionId, parentId, name = 'New Request', method, url, params, headers, body, auth, settings }) => {
    const item = request({ name, method, url, params, headers, body, auth, settings });
    await ws.addItem(collectionId, parentId ?? collectionId, item);
    return { requestId: item.id };
  });
  function openRequest(requestId) {
    if (ws.locate(requestId)?.item.type !== 'request') throw new Error('Unknown HTTP request');
    return app.openTab('request', requestId);
  }
  add('request.open', 'Open a saved HTTP request.', { requestId: 'string' }, ({ requestId }) => ({
    tabId: openRequest(requestId).id,
  }));
  add('request.send', 'Send the current draft of a saved request and record history.', { requestId: 'string' }, async ({ requestId }) => {
    const tab = openRequest(requestId);
    if (tab.abort) throw new Error('Request is already running');
    await app.sendTab(tab);
    const { response, error, tests, warnings } = tab.result;
    if (error) throw new Error(error.message);
    return { response, tests, warnings };
  });
  add('environment.list', 'List environments and variables.', {}, () => ({ environments: structuredClone(listEnvironments()) }));
  add('environment.create', 'Create an environment with variables.', {
    name: 'string?', variables: '[{key,value,enabled?,secret?}]?',
  }, async ({ name = 'New Environment', variables }) => {
    const env = await ws.addEnvironment({ name, variables });
    return { environmentId: env.id };
  });
  add('environment.select', 'Activate an environment or clear it with null.', { environmentId: 'string|null' }, async ({ environmentId }) => {
    if (environmentId !== null && !ws.getEnvironment(environmentId)) throw new Error('Unknown environment');
    await app.setEnvironment(environmentId);
    return { activeEnvId: app.environmentId };
  });
  add('history.list', 'Return up to 50 recent history entries.', {}, () => ({ history: structuredClone(listHistory()) }));
  return { overview, saveToCloud, listCollections, listEnvironments, listHistory, ...createRegistry(() => defs) };
}
