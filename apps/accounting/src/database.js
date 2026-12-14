import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    accounts: 'name number type subtype parentId role !active',
    contacts: 'name email phone type',
    items: 'name sku description #rate incomeAccountId expenseAccountId',
    transactions: 'type date number dueDate contactId accountId memo #amount #total currency !void',
    bank_lines: 'date accountId description #amount txnId',
    rules: 'name accountId',
    recurring: 'name nextDate frequency',
    tax_rates: 'name #rate',
    reconciliations: 'date accountId #balance',
    lines: 'itemId accountId description memo #qty #rate #amount #debit #credit contactId taxRateId',
    logs: 'client #at',
    sequence: '',
  },
  children: {
    'transactions.lines': 'lines',
  },
  resolve: key => ({a:'accounts', c:'contacts', i:'items', t:'transactions', b:'bank_lines', r:'rules', p:'recurring', x:'tax_rates', n:'reconciliations', log:'logs', rev:'sequence'})[key.split(':')[0]],
  preference: key => key === 'settings',
};

export const database = openSpace(model);
