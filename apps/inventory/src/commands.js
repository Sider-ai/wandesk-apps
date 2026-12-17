import { createCommandRegistry } from '../../../shared/command-registry.js';

export function createAppApi(store) {
  const api = {
    store,
    overview: () => ({
      productCount: store.products?.length || 0,
      locationCount: store.locations?.length || 0,
      products: (store.products || []).slice(0, 60),
      locations: store.locations || [],
    }),
    listProducts: () => store.products || [],
    addProduct: (data) => store.addProduct(data),
    updateProduct: (id, patch) => store.updateProduct(id, patch),
    deleteProduct: (id) => store.deleteProduct(id),
    productBySku: (sku) => store.productBySku(sku),
  };

  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Inspect the current workspace', {}, api.overview);

    add('product.list', 'List products', {},
      () => ({ products: store.products }));
    add('product.create', 'Create a product', { name: 'string', sku: 'string?', quantity: 'number?', unit: 'string?', locationId: 'string?', cost: 'number?', price: 'number?', lowStock: 'number?' },
      async (data) => ({ product: await store.addProduct(data) }));
    add('product.update', 'Edit a product', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ product: await store.updateProduct(id, patch) }));
    add('product.delete', 'Delete a product', { id: 'string' },
      async ({ id }) => { await store.deleteProduct(id); return { deletedId: id }; });
    add('product.bySku', 'Look up a product by SKU', { sku: 'string' },
      ({ sku }) => ({ product: api.productBySku(sku) ?? null }));

    add('location.list', 'List locations', {},
      () => ({ locations: store.locations }));
    add('location.create', 'Create a location', { name: 'string', note: 'string?' },
      async (data) => ({ location: await store.addLocation(data) }));
    add('location.update', 'Edit a location', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ location: await store.updateLocation(id, patch) }));
    add('location.delete', 'Delete a location', { id: 'string' },
      async ({ id }) => { await store.deleteLocation(id); return { deletedId: id }; });

    add('supplier.list', 'List suppliers', {},
      () => ({ suppliers: store.suppliers }));
    add('supplier.create', 'Create a supplier', { name: 'string', contact: 'string?', email: 'string?', phone: 'string?' },
      async (data) => ({ supplier: await store.addSupplier(data) }));
    add('supplier.update', 'Edit a supplier', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ supplier: await store.updateSupplier(id, patch) }));
    add('supplier.delete', 'Delete a supplier', { id: 'string' },
      async ({ id }) => { await store.deleteSupplier(id); return { deletedId: id }; });
    add('stock.adjust', 'Receive, remove or recount stock at a location', { id: 'product ID', delta: 'number?', set: 'number?', locationId: 'string?', note: 'string?' },
      async ({ id, ...options }) => {
        if (('set' in options) === ('delta' in options) || !Number.isFinite(options.set ?? options.delta)) {
          throw new Error('Supply either a numeric set or a numeric delta');
        }
        return { product: await store.adjustStock(id, options) };
      });
    add('stock.transfer', 'Move stock between locations', { id: 'product ID', from: 'location ID', to: 'location ID', qty: 'number', note: 'string?' },
      async ({ id, ...options }) => ({ product: await store.transferStock(id, options) }));
    add('stock.history', 'List recent inventory activity', {},
      () => ({ activity: store.activity }));

    const views = 'overview products takeout reorder stocktake history reports locations suppliers settings'.split(' ');
    add('view.open', 'Navigate to a workspace view', { name: views },
      ({ name }) => {
        if (!views.includes(name)) throw new Error('Unknown view: ' + name);
        location.hash = '#/' + (name === views[0] ? '' : name);
        return { view: name };
      });
  });
  return { ...api, ...registry };
}
