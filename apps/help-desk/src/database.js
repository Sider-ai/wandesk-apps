import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    desks: 'name owner timezone #createdAt #autoCloseDays',
    members: '',
    agents: 'uuid name username role !active #joinedAt',
    subscriptions: '',
    subscriptionsByDesk: 'server desk name role #at',
    rules: 'name type',
    counters: '#t #u #o #a',
    changes: 'k #r #at by',
    tickets: 'subject status priority type #requester #org assignee group via #createdAt #updatedAt #solvedAt #closedAt !spam #deleted #mergedInto #ver',
    events: '#ticket kind #at !public text',
    customers: 'name email uuid #org #createdAt #updatedAt',
    organizations: 'name #createdAt #updatedAt',
    articles: 'title status author #createdAt #updatedAt #views #up #down',
    files: 'name path mime #size #createdAt',
    lookup: '',
    transient: '',
  },
  children: {
    'members.rows': 'agents',
    'subscriptions.rows': 'subscriptionsByDesk',
  },
  dictionaries: { members:'entryKey', subscriptions:'entryKey' },
  ids: { agents:'uuid', subscriptionsByDesk:'entryKey' },
  resolve: key => key === 'hdu:me' ? 'subscriptions' : ({
    meta:'desks', members:'members', cfg:'rules', seq:'counters', rev:'counters', ch:'changes',
    t:'tickets', e:'events', u:'customers', o:'organizations', k:'articles', f:'files',
    ue:'lookup', uu:'lookup', rt:'lookup', ps:'lookup', od:'lookup', sv:'lookup',
    pr:'transient', inv:'transient', rl:'transient',
  })[key.split(':')[2]],
  preference: key => key === 'hdu:preferences',
};

export const database = openSpace(model);
