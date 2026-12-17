import { createCommandRegistry } from '../../../shared/command-registry.js';

export function createAppApi(store) {
  const api = {
    store,
    overview: () => ({
      currency: store.settings?.currency || 'USD',
      productCount: store.products?.length || 0,
      categoryCount: store.categories?.length || 0,
      products: (store.products || []).slice(0, 60),
      categories: store.categories || [],
      taxes: store.taxes || [],
    }),
    listProducts: () => store.productsInOrder(),
    addProduct: (input) => store.addProduct(input),
    updateProduct: (id, input) => store.updateProduct(id, input),
    deleteProduct: (id) => store.deleteProduct(id),
    listCategories: () => store.categories || [],
    addCategory: (name) => store.addCategory(name),
    addTax: (input) => store.addTax(input),
  };

  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Inspect the current workspace', {}, api.overview);

    add('product.list', 'List products', {},
      () => ({ products: api.listProducts() }));
    add('product.create', 'Create a product', { name: 'string', price: 'number', sku: 'string?', trackStock: 'boolean?', stock: 'number?', categoryId: 'string?', taxId: 'string?' },
      async (data) => ({ product: await store.addProduct(data) }));
    add('product.update', 'Edit a product', { id: 'string', patch: 'object' },
      async ({ id, patch }) => {
        const current = store.product(id);
        if (!current) throw new Error('Product not found');
        const input = { ...current, trackStock: current.stock != null, lowStock: current.lowStock ?? undefined, ...patch };
        return { product: await api.updateProduct(id, input) };
      });
    add('product.delete', 'Delete a product', { id: 'string' },
      async ({ id }) => { await store.deleteProduct(id); return { deletedId: id }; });

    add('customer.list', 'List customers', {},
      () => ({ customers: store.customers }));
    add('customer.create', 'Create a customer', { name: 'string', email: 'string?', phone: 'string?' },
      async (data) => ({ customer: await store.addCustomer(data) }));
    add('customer.update', 'Edit a customer', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ customer: await store.updateCustomer(id, { ...store.customer(id), ...patch }) }));
    add('customer.delete', 'Delete a customer', { id: 'string' },
      async ({ id }) => { await store.deleteCustomer(id); return { deletedId: id }; });

    add('category.list', 'List categories', {},
      () => ({ categories: store.categories }));
    add('category.create', 'Create a category', { name: 'string' },
      async (data) => ({ category: await api.addCategory(data.name) }));
    add('category.update', 'Edit a category', { id: 'string', patch: 'object' },
      async ({ id, patch }) => {
        await store.renameCategory(id, patch.name);
        return { category: store.category(id) };
      });
    add('category.delete', 'Delete a category', { id: 'string' },
      async ({ id }) => { await store.deleteCategory(id); return { deletedId: id }; });

    add('tax.list', 'List taxes', {},
      () => ({ taxes: store.taxes }));
    add('tax.create', 'Create a tax', { name: 'string', rate: 'number' },
      async (data) => ({ tax: await api.addTax(data) }));
    add('tax.update', 'Edit a tax', { id: 'string', patch: 'object' },
      async ({ id, patch }) => {
        await store.updateTax(id, { ...store.tax(id), ...patch });
        return { tax: store.tax(id) };
      });
    add('tax.delete', 'Delete a tax', { id: 'string' },
      async ({ id }) => { await store.deleteTax(id); return { deletedId: id }; });
    add('stock.adjust', 'Adjust tracked stock', { productId: 'string', delta: 'number', reason: 'string?', note: 'string?' },
      async (data) => ({ movement: await store.adjustStock(data) }));
    add('sale.list', 'List receipts in a date range', { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' },
      async ({ from, to }) => ({ sales: await store.salesInRange(from, to) }));
    add('sale.complete', 'Check out catalog items and record payment', { items: '[{productId, qty?}]', payment: '{method: cash|card|other|credit, tendered?}', customerId: 'string?', note: 'string?' },
      async ({ items, payment, customerId, note }) => {
        if (!['cash', 'card', 'other', 'credit'].includes(payment?.method)) throw new Error('Choose a payment method');
        const lines = items.map(({ productId, qty = 1 }) => {
          const product = store.product(productId);
          if (!product) throw new Error('Product not found');
          if (!Number.isFinite(qty) || qty <= 0 || (product.soldBy !== 'measure' && !Number.isInteger(qty))) {
            throw new Error('Invalid quantity');
          }
          const tax = store.taxFor(product);
          return {
            productId, qty, name: product.name, unitPrice: product.price,
            taxRate: tax?.rate || 0, taxName: tax?.name || '', discount: null,
            ...(product.soldBy === 'measure' ? { unit: product.unit || 'unit' } : {}),
          };
        });
        return { receipt: await store.completeSale({ lines, payment, customerId, note }) };
      });
    add('sale.refund', 'Refund receipt lines', { receiptId: 'string', date: 'YYYY-MM-DD', picks: '[{index, qty}]', method: 'string?', restock: 'boolean?' },
      async (data) => ({ receipt: await store.refundSale(data) }));
    add('sale.void', 'Void a receipt', { id: 'receipt ID', date: 'YYYY-MM-DD' },
      async ({ id, date }) => ({ receipt: await store.voidSale(id, date) }));
    add('drawer.summary', 'Summarize the cash drawer', { date: 'YYYY-MM-DD?' },
      async ({ date }) => ({ summary: await store.drawerSummary(date) }));

    const views = 'register products receipts customers reports settings'.split(' ');
    add('view.open', 'Navigate to a workspace view', { name: views },
      ({ name }) => {
        if (!views.includes(name)) throw new Error('Unknown view: ' + name);
        location.hash = '#/' + (name === views[0] ? '' : name);
        return { view: name };
      });
  });
  return { ...api, ...registry };
}
