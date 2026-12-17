import { createCommandRegistry } from '../../../shared/command-registry.js';

function checkMonth(month) {
  if (!/^\d{4}-(0[1-9]|1[012])$/.test(month)) throw new Error('Expected YYYY-MM');
}

function transaction({ type, amount, note = '', date }, id) {
  if (!['income', 'expense'].includes(type)) throw new Error('Expected income or expense');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Expected a positive amount');
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date) throw new Error('Expected a calendar date');
  return { id, type, amount, note: note.trim(), date: date + 'T12:00:00' };
}

export function ledgerCommands({ month, thisMonth, setMonth, readAllRows, writeAllRows, load }) {
  async function list({ month: key = month } = {}) {
    checkMonth(key);
    const transactions = (await readAllRows()).filter(r => r.date.startsWith(key))
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    let income = 0, expense = 0;
    for (const row of transactions) {
      if (row.type === 'income') income += row.amount;
      else expense += row.amount;
    }
    return { month: key, transactions, income, expense, balance: income - expense };
  }
  async function overview() {
    const { transactions, ...summary } = await list();
    return { ...summary, count: transactions.length };
  }
  async function save(rows, row) {
    await writeAllRows(rows);
    await load(month);
    return { transaction: row };
  }
  async function find(id) {
    const rows = await readAllRows();
    const index = rows.findIndex(r => r.id === id);
    if (index < 0) throw new Error('Transaction not found');
    return { rows, index };
  }
  return { overview, ...createCommandRegistry(add => {
    add('ledger.overview', 'Summarize the displayed month', {}, overview);
    add('view.month', 'Display a month through the current month', { month: 'YYYY-MM' }, async ({ month: key }) => {
      checkMonth(key);
      if (key > thisMonth) throw new Error('Future month');
      setMonth(key);
      return list({ month: key });
    });
    add('transaction.list', 'List monthly transactions and totals', { month: 'YYYY-MM?' }, list);
    add('transaction.get', 'Read one transaction', { id: 'number' }, async ({ id }) => {
      const { rows, index } = await find(id);
      return { transaction: rows[index] };
    });
    const fields = { type: 'income|expense', amount: 'positive number', date: 'YYYY-MM-DD', note: 'string?' };
    add('transaction.add', 'Record income or expense', fields, async args => {
      const rows = await readAllRows();
      const row = transaction(args, rows.reduce((n, r) => Math.max(n, r.id), 0) + 1);
      rows.push(row);
      return save(rows, row);
    });
    add('transaction.update', 'Change transaction fields', {
      id: 'number', type: 'income|expense?', amount: 'positive number?', date: 'YYYY-MM-DD?', note: 'string?',
    }, async ({ id, ...patch }) => {
      const { rows, index } = await find(id);
      const old = rows[index];
      rows[index] = transaction({ ...old, date: old.date.slice(0, 10), ...patch }, id);
      return save(rows, rows[index]);
    });
    add('transaction.delete', 'Remove a transaction', { id: 'number' }, async ({ id }) => {
      const { rows, index } = await find(id);
      return save(rows, rows.splice(index, 1)[0]);
    });
  }) };
}
