import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    registry: 'activeId',
    companies: 'label #createdAt',
    company: 'name entityType jurisdiction currency incorporated #poolAuthorized',
    plans: 'name #reserve #createdAt',
    valuations: 'date #pricePerShare #value',
    splits: 'date #numerator #denominator',
    classes: 'name kind #authorized #pricePerShare #conversionPrice',
    stakeholders: 'name email type departed #createdAt',
    securities: 'stakeholderId classId planId kind label date #quantity #pricePerShare #cashInvested #strikePrice #principal #cap #discount #createdAt cancelledDate convertedAt',
    scenarios: 'name #createdAt #updatedAt',
    exits: 'name #createdAt #updatedAt',
    hiring: 'name #createdAt #updatedAt',
    activity: 'action #at',
    restorePoints: 'label #at',
    audit: 'latest #count',
    events: 'companyId recordedAt effectiveDate operation source explanation',
    nodes: 'companyId previous recordedAt operation',
    decisions: 'status at',
    intents: '',
    changes: 'field effectiveDate',
  },
  children: {
    'registry.companies': 'companies',
    'company.plans': 'plans',
    'company.valuations': 'valuations',
    'company.splits': 'splits',
    'events.changes': 'changes',
  },
  resolve: key => {
    const parts = key.split(':');
    if (parts.length === 3) return 'registry';
    if (parts[2] !== 'audit' || parts.length === 4) return parts[2];
    return { blob:'events', node:'nodes', decision:'decisions', intent:'intents' }[parts[5]];
  },
  preference: key => key.includes(':settings:'),
};

export const database = openSpace(model);
