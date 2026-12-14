import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    products: 'name sku barcode category unit #quantity locationId supplierId familyId #cost #price #lowStock #reorderQty !archived #createdAt #updatedAt',
    stock: 'locationId #qty',
    families: 'name category',
    locations: 'name note',
    suppliers: 'name contact email phone website #leadTimeDays #minOrder',
    activity: '#at kind productId locationId name unit #delta #quantity note reason #cost #price',
    archives: 'month #count',
    orders: 'supplierId supplierName reference status #orderedAt #receivedAt #closedAt',
    order_lines: 'productId name sku code unit #qty #received #price',
    sources: 'supplierId code #price #packSize #leadTimeDays !preferred',
    components: 'productId #qty',
    counts: '#startedAt #updatedAt !blind',
    count_lines: 'productId name sku unit bin #expected #counted',
    stocktakes: '#startedAt #committedAt #counted #value',
    takeout: '#startedAt #updatedAt reason locationId note',
    takeout_lines: 'productId name sku barcode unit #qty #price reason locationId',
    snapshots: 'name #at',
    backups: 'name #at',
    backup: 'name #at',
    op: '#at',
  },
  children: {
    'products.stock': 'stock',
    'products.sources': 'sources',
    'products.components': 'components',
    'orders.lines': 'order_lines',
    'counts.rows': 'count_lines',
    'takeout.lines': 'takeout_lines',
  },
  ids: {stock:'locationId'},
  maps: { 'products.stock': ['locationId','qty'] },
  resolve: key => key.split(':')[1],
  preference: key => key.includes(':settings:'),
};

export const database = openSpace(model);
