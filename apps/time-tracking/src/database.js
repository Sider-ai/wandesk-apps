import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    clients: 'name #rate currency !archived',
    projects: 'name clientId #rate !billable !archived',
    months: '',
    timer: '#startedAt projectId task notes !billable',
    backups: 'date #size',
    invoices: 'number clientId currency #total date #createdAt',
    entries: 'date projectId task notes #seconds #startedAt #endedAt !billable #rate #invoicedAt #lockedRate lockedCurrency #createdAt #updatedAt',
  },
  resolve: key => key.split(':')[1],
  preference: key => key.includes(':settings:'),
};

export const database = openSpace(model);
