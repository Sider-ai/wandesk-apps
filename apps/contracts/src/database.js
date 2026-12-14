import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    contracts: 'title contactId type status #value currency billing startDate endDate !autoRenew #termMonths #noticeDays notes #createdAt #updatedAt #deletedAt',
    contacts: 'name email company phone notes #deletedAt',
    obligations: 'text due !done owner',
    documents: 'name path type #size #deletedAt',
    terms: 'start end ending',
    decisions: 'kind date',
  },
  children: {
    'contracts.obligations': 'obligations',
    'contracts.documents': 'documents',
    'contracts.termHistory': 'terms',
    'contracts.decision': 'decisions',
  },
  resolve: key => key.split(':')[1],
  preference: key => key.includes(':settings:'),
};

export const database = openSpace(model);
