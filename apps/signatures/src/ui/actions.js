/**
 * Document actions shared by views: downloads, links, reminders, void and
 * delete, and what happens when pulled responses complete a document.
 */

import { store } from '../lib/store.js';
import { buildSignedPdf } from '../lib/flatten.js';
import { toast } from './toast.js';
import { confirmDialog } from './modal.js';

export function downloadBytes(bytes, filename) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function baseName(doc) {
  return (doc.title || 'document').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'document';
}

export async function downloadOriginal(doc) {
  const bytes = await store.readPdf(doc.id);
  downloadBytes(bytes, `${baseName(doc)}.pdf`);
}

/**
 * Download the document with every signature collected so far. Completed
 * documents get the stored flattened copy (built once, then reused).
 */
export async function downloadSigned(doc) {
  if (doc.status === 'completed') {
    const stored = await store.readSignedPdf(doc.id);
    if (stored) {
      downloadBytes(stored, `${baseName(doc)} (signed).pdf`);
      return;
    }
  }
  const bytes = await buildAndMaybeStoreSignedPdf(doc);
  downloadBytes(bytes, `${baseName(doc)} (signed).pdf`);
}

export async function buildAndMaybeStoreSignedPdf(doc) {
  const [original, values] = await Promise.all([
    store.readPdf(doc.id),
    store.readSigData(doc.id),
  ]);
  const bytes = await buildSignedPdf(original, doc, values, {
    certificate: doc.status === 'completed',
  });
  if (doc.status === 'completed') {
    await store.writeSignedPdf(doc.id, bytes).catch(() => {});
  }
  return bytes;
}

/**
 * Copy a document into a fresh draft and open it: same PDF, same people, same
 * field layout, no signatures and no links. The one-action version of "send
 * this again".
 */
export async function duplicateDocFlow(doc, { navigate } = {}) {
  try {
    const copy = await store.duplicateDoc(doc.id);
    toast(`Copied to "${copy.title}"`, { icon: 'copy' });
    navigate?.(`#/doc/${copy.id}/edit`);
    return copy;
  } catch (err) {
    console.error(err);
    toast('Could not duplicate that document. Check your connection', { icon: 'wifiOff' });
    return null;
  }
}

export async function handleCompleted(doc) {
  try {
    await buildAndMaybeStoreSignedPdf(doc);
  } catch (err) {
    console.error(err);
  }
}

export async function voidDocFlow(doc) {
  const ok = await confirmDialog({
    title: 'Void this document?',
    message: 'This cannot be undone.',
    confirmLabel: 'Void document',
  });
  if (!ok) return false;
  await store.voidDoc(doc.id);
  toast('Document voided', { icon: 'ban' });
  return true;
}

export async function deleteDocFlow(doc) {
  const ok = await confirmDialog({
    title: 'Delete this document?',
    message: 'The document and its file are permanently removed.',
    confirmLabel: 'Delete',
  });
  if (!ok) return false;
  await store.deleteDoc(doc.id);
  toast('Document deleted', { icon: 'trash' });
  return true;
}
