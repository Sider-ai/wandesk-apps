import { createCommandRegistry } from '../../../shared/command-registry.js';
import { billingDefaults, defaultTaxes, termDays, docStatus } from './lib/doc.js';
import { addDays, todayISO, isISODate } from './lib/dates.js';
import { docTotals } from './lib/money.js';
import { uid } from './lib/util.js';
import { reportFor } from './lib/reports.js';

const views = 'home invoices quotes clients recurring receipts reports items trash settings'.split(' ');
const byId = { id: 'string' };

export function createAppApi(store) {
  const api = {
    store,
    overview: () => ({
      currency: store.settings.currency || 'USD',
      clientCount: store.clients.length,
      documentCount: store.docs().length,
      readOnly: !!store.readOnly,
    }),
    listClients: () => store.clients || [],
    addClient: (input) => store.addClient(input),
    updateClient: (id, patch) => store.updateClient(id, patch),
    deleteClient: (id) => store.deleteClient(id),
    listDocs: (opts) => (typeof store.listDocs === 'function' ? store.listDocs(opts) : store.docs()),
    saveDoc: (doc) => store.saveDoc(doc),
    deleteDoc: (id) => store.deleteDoc(id),
    addPayment: (docId, input) => store.addPayment(docId, input),
  };
  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Inspect the current workspace', {}, api.overview);
    add('view.open', 'Open an application page', { page: views.join('|') }, ({ page }) => {
      if (!views.includes(page)) throw new Error('Unknown page');
      location.hash = '#/' + (page === 'home' ? '' : page);
      return { page };
    });
    add('client.list', 'List active clients', {}, () => ({ clients: api.listClients() }));
    add('client.add', 'Create a client', { name: 'string', email: 'string?', company: 'string?', address: 'string?', phone: 'string?', currency: 'string?' }, async data => {
      if (!data.name?.trim() && !data.company?.trim()) throw new Error('Missing client name');
      return { client: await api.addClient(data) };
    });
    add('client.update', 'Edit a client', { ...byId, patch: 'partial client' }, async ({ id, patch }) => {
      if (!store.client(id)) throw new Error('Unknown client');
      await api.updateClient(id, patch);
      return { client: store.client(id) };
    });
    add('client.delete', 'Move a client to trash', byId, async ({ id }) => {
      if (!store.client(id)) throw new Error('Unknown client');
      await api.deleteClient(id);
      return { clientId: id };
    });

    function getDoc(id) {
      const doc = store.doc(id);
      if (!doc) throw new Error('Unknown document');
      return doc;
    }
    function describe(doc) {
      return { doc, totals: docTotals(doc), status: docStatus(doc, todayISO()) };
    }
    function checkItems(items) {
      if (!Array.isArray(items) || !items.length || items.some(i => !i.name?.trim() || !Number.isFinite(i.qty) || i.qty <= 0 || !Number.isFinite(i.rate))) {
        throw new Error('Provide items with a name, positive qty and numeric rate');
      }
    }
    for (const kind of ['invoice', 'quote']) {
      const end = kind === 'invoice' ? 'dueDate' : 'validUntil';
      add(kind + '.create', 'Reserve a number and save a draft ' + kind, {
        clientId: 'string', items: '{name,qty,rate}[]', issueDate: 'YYYY-MM-DD?', [end]: 'YYYY-MM-DD?', currency: 'string?', notes: 'string?',
      }, async data => {
        const client = store.client(data.clientId);
        if (!client) throw new Error('Unknown client');
        checkItems(data.items);
        const settings = store.settings;
        const defaults = billingDefaults(settings, client);
        const issueDate = data.issueDate ?? todayISO();
        if (!isISODate(issueDate)) throw new Error('Invalid issue date');
        const days = kind === 'invoice' ? defaults.paymentTermsDays : termDays(settings.quoteValidDays, 30);
        const until = data[end] ?? addDays(issueDate, days);
        if (!isISODate(until) || until < issueDate) throw new Error('Invalid ' + end);
        const number = await store.reserveNumber(kind, issueDate);
        return describe(await api.saveDoc({
          id: uid(), kind, number, status: 'draft', clientId: client.id, issueDate, [end]: until,
          currency: data.currency || defaults.currency, notes: data.notes ?? defaults.notes,
          items: data.items.map(item => ({ ...item, id: uid() })), taxes: defaultTaxes(settings, client),
          discountType: 'none', discountValue: 0, payments: [], createdAt: Date.now(),
        }));
      });
    }
    add('doc.list', 'List invoices and quotes', { kind: 'invoice|quote?', clientId: 'string?' }, ({ kind, clientId }) => ({
      docs: api.listDocs().filter(d => (!kind || d.kind === kind) && (!clientId || d.clientId === clientId)),
    }));
    add('doc.get', 'Read document, totals and effective status', byId, ({ id }) => describe(getDoc(id)));
    add('doc.save', 'Save a complete invoice or quote', { doc: 'full document including id, kind, number, issueDate and items' }, async ({ doc }) => {
      if (!doc.id || !doc.number || !['invoice', 'quote'].includes(doc.kind) || !isISODate(doc.issueDate)) throw new Error('Incomplete document');
      checkItems(doc.items);
      return describe(await api.saveDoc(doc));
    });
    add('doc.status', 'Set document status without sending mail', { ...byId, status: 'draft|sent|void|accepted|declined' }, async ({ id, status }) => {
      const allowed = getDoc(id).kind === 'quote' ? ['draft', 'sent', 'accepted', 'declined'] : ['draft', 'sent', 'void'];
      if (!allowed.includes(status)) throw new Error('Invalid document status');
      await store.setDocStatus(id, status);
      return describe(getDoc(id));
    });
    add('doc.delete', 'Move document to trash', byId, async ({ id }) => {
      getDoc(id);
      await api.deleteDoc(id);
      return { docId: id };
    });
    add('quote.convert', 'Convert a quote to a linked invoice', byId, async ({ id }) => {
      const invoice = await store.convertQuote(id);
      if (!invoice) throw new Error('Quote unavailable or already converted');
      return describe(invoice);
    });
    add('payment.list', 'List receipts and refunds', {}, () => ({ receipts: store.receipts() }));
    add('payment.add', 'Record an invoice payment or refund', { docId: 'string', amount: 'positive number', date: 'YYYY-MM-DD?', method: 'string?', refund: 'boolean?', note: 'string?' }, async ({ docId, ...input }) => {
      if (!Number.isFinite(input.amount) || input.amount <= 0 || (input.date && !isISODate(input.date))) throw new Error('Invalid payment');
      const payment = await api.addPayment(docId, input);
      if (!payment) throw new Error('Payment or refund rejected');
      return { payment, ...describe(getDoc(docId)) };
    });
    add('payment.delete', 'Move a payment to trash', { docId: 'string', paymentId: 'string' }, async ({ docId, paymentId }) => {
      if (!getDoc(docId).payments?.some(p => p.id === paymentId)) throw new Error('Unknown payment');
      await store.deletePayment(docId, paymentId);
      return describe(getDoc(docId));
    });
    add('report.summary', 'Invoiced and collected totals by currency', { kind: 'year|quarter|month?', year: 'integer?', index: 'quarter or month number?' },
      ({ kind = 'year', year = new Date().getFullYear(), index = 1 }) => ({
        report: reportFor(store.docs(), store.clients, { kind, year, index }, { baseCurrency: store.settings.currency }),
      }));
  });
  return { ...api, ...registry };
}
