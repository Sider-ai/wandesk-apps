import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    clients: 'name company email phone address',
    items: 'name description #qty #rate #price',
    recurring: 'clientId freq #anchorDay nextDue !paused',
    years: '',
    documents: 'kind number clientId issueDate dueDate status currency quoteId invoiceId #total #subtotal #discount #tax #createdAt #updatedAt',
    lines: 'name description #qty #quantity #rate #price #amount #taxRate',
    payments: 'date #amount method reference',
    attachments: 'name path type #size #addedAt',
  },
  children: {
    'documents.items': 'lines',
    'documents.payments': 'payments',
    'documents.attachments': 'attachments',
  },
  resolve: key => key.startsWith('year:') ? 'documents' : key.split(':')[1],
  preference: key => key.includes(':settings:'),
};

export const database = openSpace(model);
