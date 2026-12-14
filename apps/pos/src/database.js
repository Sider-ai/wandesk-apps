import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    settlements: '#at',
    products: 'name sku #price #cost #stock categoryId taxId slot barcode',
    categories: 'name',
    taxes: 'name #rate',
    discounts: 'name type #value',
    customers: 'name email phone',
    credit: 'customerId receiptId #amount #at',
    months: '',
    holds: 'name #at',
    draft: '#at',
    drawers: '',
    stock_months: '',
    stocktake: '#startedAt',
    stocktake_months: '',
    snapshots: 'name path #at',
    sales: 'number date #at currency type customerId #subtotal #total #tax #discountAmount !voided #voidedAt originalId note',
    lines: 'productId name #unitPrice #qty #unitCost #subtotal #taxRate #discountAmount #tax #total',
    payments: 'method #amount',
    drawer: 'date #openedAt #closedAt #opening #closing',
    stock: 'date productId #at #delta #quantity reason',
    counts: 'date #at #counted',
  },
  children: {
    'sales.lines': 'lines',
    'sales.payments': 'payments',
  },
  resolve: key => key.split(':')[1].replaceAll('-', '_'),
  preference: key => key.includes(':settings:'),
};

export const database = openSpace(model);
