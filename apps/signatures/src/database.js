import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    documents: 'title fileName #pageCount note status !signOrder pdfAbsPath #createdAt #updatedAt #sentAt #completedAt',
    templates: 'title fileName #pageCount #createdAt',
    signers: 'name email status #signedAt',
    fields: 'signerId type #page #x #y #width #height !required',
    audit: 'kind type signerId #at',
  },
  children: {
    'documents.signers': 'signers',
    'documents.fields': 'fields',
    'documents.audit': 'audit',
  },
  resolve: key => key.startsWith('sig:doc:') ? 'documents' : 'templates',
  preference: key => key.includes(':settings:'),
};

export const database = openSpace(model);
