import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    transactions: 'type #amount note date',
  },
  resolve: key => key,
  preference: () => false,
};

export const database = openSpace(model);
