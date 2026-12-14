import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    catalog: '#v',
    bases: 'name color icon !starred deletedAt #createdAt #updatedAt',
    schemas: 'name color icon #v',
    tables: 'name primaryFieldId #nextNumber',
    fields: 'name type description',
    views: 'name type',
    chunks: '#v',
    records: '#o #ct #mt cb mb',
    cells: 'fieldId value',
    links: '',
  },
  children: {
    'catalog.bases': 'bases',
    'schemas.tables': 'tables',
    'tables.fields': 'fields',
    'tables.views': 'views',
    'chunks.records': 'records',
    'records.c': 'cells',
    'cells.value': 'links',
  },
  measure: value => new Blob([JSON.stringify(value)]).size,
  maps: { 'records.c': ['fieldId', 'value'] },
  ids: { cells: 'fieldId' },
  resolve: key => key === 'index.json' ? 'catalog' : key.endsWith('/base.json') ? 'schemas' : 'chunks',
  preference: () => false,
};

export const database = openSpace(model);
