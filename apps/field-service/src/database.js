import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    team: 'name email phone role color #laborRate !active',
    products: '!active name kind description #unitPrice #unitCost !taxable',
    clients: 'firstName lastName company !useCompanyName !billingSame leadSource notes createdAt updatedAt',
    jobs: '#number clientId propertyId title instructions billing createdAt quoteId',
    quotes: '#number clientId propertyId title #taxRate status sentAt approvedAt createdAt jobId message',
    invoices: '#number clientId propertyId subject #taxRate issueDate terms dueDate sentAt createdAt',
    payments: 'invoiceId clientId #amount method date reference createdAt',
    requests: '#number clientId propertyId title details source createdAt',
    expenses: 'date title category #amount paidBy notes createdAt jobId',
    time_entries: 'memberId date start end notes createdAt',
    events: 'kind title date start end notes',
    items: 'productId name description #qty #unitPrice #unitCost !taxable',
    visits: 'date start end status',
    properties: 'name street city state postalCode',
    meta: '',
    seq: '',
  },
  children: {
    'jobs.visits': 'visits',
    'clients.properties': 'properties',
    'jobs.items': 'items',
    'invoices.items': 'items',
    'quotes.items': 'items',
  },
  resolve: key => {
    const [, kind, bucket] = key.split(':');
    if (kind !== 'r') return kind;
    const name = bucket.split('_')[0];
    return name.startsWith('tx.') ? 'transactions' : name.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
  },
  preference: key => key.endsWith(':settings'),
};

export const database = openSpace(model);
