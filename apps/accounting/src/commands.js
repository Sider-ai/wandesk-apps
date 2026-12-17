import { createCommandRegistry } from '../../../shared/command-registry.js';
import { REPORTS, reportControls, runReport } from './lib/reports.js';
import { TYPE_KEYS } from './lib/accounts.js';
import { TXN_TYPES } from './lib/txn.js';
import { today } from './lib/dates.js';

const views = 'home customers vendors items accounts banking rules reconcile reports recurring sales-tax audit settings'.split(' ');
const byId = { id: 'string' };

export function createAppApi(store, sync, COLLECTIONS) {
  const api = {
    store,
    sync,
    overview: () => ({
      company: store.settings.company || {},
      currency: store.settings.currency || 'USD',
      accounts: store.chart().slice(0, 60).map(({ account: a }) => ({ id: a.id, name: a.name, type: a.type, balance: store.accountBalance(a.id) })),
      customerCount: store.contactsOf('customer').length,
      vendorCount: store.contactsOf('vendor').length,
      txnCount: store.txns?.size || 0,
    }),
    listAccounts: (opts) => store.chart(opts),
    saveAccount: (a) => store.saveAccount(a),
    accountBalance: (id, opts) => store.accountBalance(id, opts),
    listContacts: (kind) => store.contactsOf(kind),
    saveContact: (c) => store.saveContact(c),
    listItems: () => store.itemsList(),
    saveItem: (item) => store.saveItem(item),
    listTxns: () => (store.txns ? [...store.txns.values()] : []),
    putTxn: (record) => store.put(COLLECTIONS.txns, record),
    removeTxn: (id) => store.remove(COLLECTIONS.txns, id),
    flush: () => sync.flush(),
  };
  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Inspect the current workspace', {}, api.overview);
    add('view.open', 'Open an application page', { page: views.join('|') }, ({ page }) => {
      if (!views.includes(page)) throw new Error('Unknown page');
      location.hash = '#/' + page;
      return { page };
    });
    add('project.flush', 'Flush queued cloud writes', {}, async () => {
      await api.flush();
      return { pending: sync.pending };
    });
    add('account.list', 'List chart of accounts', { includeInactive: 'boolean?' }, args => ({ accounts: api.listAccounts(args).map(({ account, depth }) => ({ ...account, depth })) }));
    add('account.save', 'Create or edit an account', { id: 'string?', name: 'string', type: TYPE_KEYS.join('|'), parentId: 'string?', number: 'string?' }, data => {
      const account = { ...store.account(data.id), ...data };
      if (!TYPE_KEYS.includes(account.type)) throw new Error('Unknown account type');
      return { account: api.saveAccount(account) };
    });
    add('account.balance', 'Account balance in cents', { ...byId, asOf: 'YYYY-MM-DD?', includeSubs: 'boolean?' }, ({ id, ...opts }) => {
      if (!store.account(id)) throw new Error('Unknown account');
      return { balance: api.accountBalance(id, opts) };
    });
    add('account.delete', 'Delete or deactivate an account', byId, ({ id }) => {
      if (!store.account(id)) throw new Error('Unknown account');
      return { result: store.deleteAccount(id) };
    });
    const kind = 'customer|vendor';
    add('contact.list', 'List customers or vendors', { kind }, args => ({ contacts: api.listContacts(args.kind) }));
    add('contact.save', 'Create or edit a customer or vendor', { id: 'string?', kind, displayName: 'string', email: 'string?', phone: 'string?' }, data => {
      const contact = { ...store.contact(data.id), ...data };
      if (!['customer', 'vendor'].includes(contact.kind)) throw new Error('Unknown contact kind');
      return { contact: api.saveContact(contact) };
    });
    add('contact.delete', 'Delete or deactivate a contact', byId, ({ id }) => {
      if (!store.contact(id)) throw new Error('Unknown contact');
      return { result: store.deleteContact(id) };
    });
    add('item.list', 'List active products and services', {}, () => ({ items: api.listItems() }));
    add('item.save', 'Create or edit a product or service', { id: 'string?', name: 'string', kind: 'service|nonInventory?', rate: 'cents?', incomeAccountId: 'string?', active: 'boolean?' },
      data => ({ item: api.saveItem({ ...store.item(data.id), ...data }) }));

    add('txn.list', 'List transactions', {}, () => ({ transactions: api.listTxns() }));
    add('txn.put', 'Validate and save a complete transaction', { type: Object.keys(TXN_TYPES).join('|'), date: 'YYYY-MM-DD', id: 'string?', lines: 'transaction lines?', contactId: 'string?', accountId: 'string?', amount: 'cents?' },
      data => ({ txn: store.saveTxn(data) }));
    add('txn.remove', 'Delete a transaction and unlink dependencies', byId, ({ id }) => {
      if (!store.txn(id)) throw new Error('Unknown transaction');
      return { before: store.deleteTxn(id) };
    });
    add('txn.void', 'Void a transaction', byId, ({ id }) => {
      if (!store.txn(id)) throw new Error('Unknown transaction');
      store.voidTxn(id);
      return { txn: store.txn(id) };
    });
    add('ledger.journal', 'Post a balanced journal entry in cents', { date: 'YYYY-MM-DD?', memo: 'string?', lines: '{accountId,debit?,credit?}[]' },
      ({ date = today(), memo, lines }) => ({ txn: store.saveTxn({ type: 'journal', date, memo, lines }) }));
    add('ledger.postings', 'Inspect transaction debits and credits', { ...byId, basis: 'accrual|cash?' }, ({ id, basis }) => {
      const txn = store.txn(id);
      if (!txn) throw new Error('Unknown transaction');
      return { postings: store.ledgerPostingsOf(txn, basis) };
    });
    for (const { id, title } of REPORTS) {
      const controls = reportControls(id);
      const fields = controls.asOf ? { asOf: 'YYYY-MM-DD?' } : { from: 'YYYY-MM-DD?', to: 'YYYY-MM-DD?' };
      if (controls.basis) fields.basis = 'accrual|cash?';
      add('report.' + id, title, id === 'reconDiscrepancy' ? {} : fields, args => {
        const to = args.to ?? args.asOf ?? today();
        const from = args.from ?? to.slice(0, 4) + '-01-01';
        return { report: runReport(store, id, { ...args, from, to, asOf: args.asOf ?? to }) };
      });
    }
  });
  return { ...api, ...registry };
}
