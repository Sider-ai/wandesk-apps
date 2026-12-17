import { createCommandRegistry } from '../../../shared/command-registry.js';
import { uid } from './lib/util.js';
import { sendBlockers, FIELD_TYPES, DOC_LIMITS, makeField, signerProgress, deriveStatus } from './lib/model.js';

export function createCommands(store) {
  const shortcuts = {
    store,
    overview: () => {
      const documents = store.listDocs();
      const templates = store.listTemplates();
      return {
        documentCount: documents.length, templateCount: templates.length,
        documents: documents.slice(0, 50), templates: templates.slice(0, 30),
      };
    },
    listDocuments: () => store.listDocs() || [],
    listTemplates: () => store.listTemplates() || [],
  };
  const registry = createCommandRegistry(add => {
    add('project.overview', 'Inspect the current workspace', {}, shortcuts.overview);
    add('view.current', 'Read the current route', {}, () => ({ hash: location.hash || '#/' }));
    const views = 'documents detail edit sign settings'.split(' ');
    add('view.open', 'Navigate to an app view', { view: views.join('|'), id: 'record ID for detail views?' }, ({ view, id }) => {
      if (!views.includes(view)) throw new Error('Unknown view');
      let path = view === 'documents' ? '/' : '/settings';
      if (['detail', 'edit', 'sign'].includes(view)) {
        documentById(id);
        path = '/doc/' + id + (view === 'detail' ? '' : '/' + view);
      }
      location.hash = path;
      return { path };
    });

    function documentById(id) {
      const doc = store.getDoc(id);
      if (!doc) throw new Error('Unknown document');
      return doc;
    }
    function draft(id) {
      const doc = documentById(id);
      if (doc.status !== 'draft') throw new Error('Only drafts can be edited');
      return doc;
    }
    const docId = { id: 'document ID' };
    const templateId = { id: 'template ID' };
    add('documents.list', 'List documents by last update', {}, () => ({ documents: shortcuts.listDocuments() }));
    add('documents.get', 'Read a document including its audit trail', docId, ({ id }) => ({ document: documentById(id) }));
    add('documents.create', 'Import a PDF as a draft', { title: 'string?', fileName: 'string?', pdfBase64: 'base64 PDF', note: 'string?' },
      async ({ title, fileName, pdfBase64, note }) => {
        const pdfBytes = Uint8Array.from(atob(pdfBase64), c => c.charCodeAt(0));
        const { PDFDocument } = await import('pdf-lib');
        const pageCount = (await PDFDocument.load(pdfBytes)).getPageCount();
        if (!pageCount) throw new Error('The PDF needs at least one page');
        return { document: await store.createDoc({ title, fileName, pdfBytes, pageCount, note }) };
      });
    add('documents.update', 'Edit draft metadata', { ...docId, title: 'string?', note: 'string?' }, async ({ id, title, note }) => {
      const doc = draft(id);
      return { document: await store.patchDoc(id, { title: title ?? doc.title, note: note ?? doc.note }) };
    });
    add('documents.duplicate', 'Copy a document into a new draft', { ...docId, title: 'string?' },
      async ({ id, title }) => ({ document: await store.duplicateDoc(id, { title }) }));
    add('documents.delete', 'Delete a document and its files', docId, async ({ id }) => {
      documentById(id);
      await store.deleteDoc(id);
    });
    add('signers.add', 'Add the owner as the self-signer', { ...docId, name: 'string?', email: 'string?' }, async ({ id, name, email }) => {
      const doc = draft(id);
      if (doc.signers.length) throw new Error('This draft already has a signer');
      const signer = { id: uid(), name: name || store.settings.fullName || store.user?.username || 'Me',
        email: email || store.user?.email || '', isMe: true, status: 'pending' };
      await store.patchDoc(id, { signers: [signer] });
      return { signer };
    });
    add('fields.add', 'Place a field by its center', {
      ...docId, signerId: 'string', type: FIELD_TYPES.map(f => f.type).join('|'), page: 'zero-based integer?', x: '0..1?', y: '0..1?',
    }, async ({ id, signerId, type = 'signature', page = 0, x = 0.5, y = 0.5 }) => {
      const doc = draft(id);
      if (!doc.signers.some(s => s.id === signerId)) throw new Error('Unknown signer');
      if (!FIELD_TYPES.some(f => f.type === type) || doc.fields.length >= DOC_LIMITS.fields) throw new Error('Invalid field type or field limit reached');
      if (!Number.isInteger(page) || page < 0 || page >= doc.pageCount || ![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) throw new Error('Invalid field position');
      const field = makeField({ signerId, type, page, x, y });
      await store.patchDoc(id, { fields: [...doc.fields, field] });
      return { field };
    });
    add('fields.delete', 'Remove a draft field', { ...docId, fieldId: 'string' }, async ({ id, fieldId }) => {
      const doc = draft(id);
      const fields = doc.fields.filter(f => f.id !== fieldId);
      if (fields.length === doc.fields.length) throw new Error('Unknown field');
      await store.patchDoc(id, { fields });
    });
    add('signing.status', 'Check signature progress', docId, ({ id }) => {
      const doc = documentById(id);
      return { status: deriveStatus(doc), ...signerProgress(doc) };
    });
    add('signing.start', 'Fingerprint the draft and open self-signing', docId, async ({ id }) => {
      const doc = draft(id);
      if (doc.sample) throw new Error('Samples cannot be signed');
      const [problem] = sendBlockers(doc);
      if (problem) throw new Error(problem);
      await store.recordFingerprint(id);
      const document = await store.startSigning(id);
      location.hash = '/doc/' + id + '/sign';
      return { document };
    });
    add('signing.void', 'Void a pending signing request', { ...docId, reason: 'string?' }, async ({ id, reason }) => {
      if (!['sent', 'expired'].includes(documentById(id).status)) throw new Error('Expected a pending request');
      return { document: await store.voidDoc(id, reason) };
    });
    add('templates.list', 'List saved templates', {}, () => ({ templates: shortcuts.listTemplates() }));
    add('templates.save', 'Save a layout from a document', { ...docId, name: 'string?' },
      async ({ id, name }) => ({ template: await store.saveTemplateFromDoc(documentById(id), { name }) }));
    add('templates.use', 'Create a draft from a template', { ...templateId, title: 'string?', roleValues: 'object?' },
      async ({ id, ...options }) => ({ document: await store.createDocFromTemplate(id, options) }));
    add('templates.rename', 'Rename a template', { ...templateId, name: 'string' },
      async ({ id, name }) => ({ template: await store.patchTemplate(id, { name }) }));
    add('templates.delete', 'Remove a template and its PDF', templateId, async ({ id }) => {
      if (!store.getTemplate(id)) throw new Error('Unknown template');
      await store.deleteTemplate(id);
    });
  });
  return { ...shortcuts, ...registry };
}
