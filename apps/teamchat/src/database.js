import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    workspaces: 'name',
    channels: 'name',
    messages: 'text parent #time !pinned',
    attachments: 'path name #size',
  },
  children: {
    'workspaces.channels': 'channels',
    'messages.attachments': 'attachments',
  },
  resolve: key => key.startsWith('messages:') ? 'messages' : 'workspaces',
  preference: key => key === 'tcu:me',
};

export const database = openSpace(model);
