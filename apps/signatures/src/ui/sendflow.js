import { toast } from './toast.js';
import { store } from '../lib/store.js';
import {
  DOC_LIMITS,
  isValidInput, inputTypeHint,
} from '../lib/model.js';
export function sendBlockers(doc) {
  const problems = [];
  if (doc.signers.some((s) => !s.isMe)) problems.push('Remove other signers to sign this document yourself.');
  if (!doc.signers.length) problems.push('Add at least one signer.');
  if (doc.signers.length > DOC_LIMITS.signers) {
    problems.push(`${doc.signers.length} signers is more than the ${DOC_LIMITS.signers} one document can carry. Remove some, or split the document.`);
  }
  if (doc.fields.length > DOC_LIMITS.fields) {
    problems.push(`${doc.fields.length} fields is more than the ${DOC_LIMITS.fields} one document can carry. Remove some before signing.`);
  }
  for (const signer of doc.signers) {
    const own = doc.fields.filter((f) => f.signerId === signer.id);
    if (!own.length) {
      problems.push(`${signer.name || signer.email || 'A signer'} has no fields on the document.`);
    } else if (own.every((f) => f.readOnly === true)) {
      // Every field of theirs is filled in and locked, so there is nothing
      // for them to do and nothing to collect.
      problems.push(`${signer.name || signer.email || 'A signer'} has only read-only fields, so there is nothing for them to fill in.`);
    }
  }
  // A read-only text field carries the sender's own value and nothing else:
  // left empty, the signer is shown a locked, blank box and the completed
  // copy has nothing to draw there. (A read-only checkbox left unticked is a
  // real value.)
  const blank = doc.fields.filter((f) => f.readOnly === true && f.type === 'text'
    && !(typeof f.preset === 'string' && f.preset.trim()));
  if (blank.length) {
    const label = blank[0].label || 'Text';
    problems.push(blank.length === 1
      ? `The read-only field "${label}" on page ${blank[0].page + 1} has nothing filled in. Fill it in, or let the signer.`
      : `${blank.length} read-only text fields have nothing filled in. Fill them in, or let the signer.`);
  }
  // Filled in, but not with what the field accepts ("$1,250" in a Number
  // field): the signer sees it, yet the completed copy skips any value that
  // fails its type, so the box came out blank on the signed PDF.
  const misfit = doc.fields.find((f) => f.readOnly === true && f.type === 'text'
    && typeof f.preset === 'string' && f.preset.trim() && !isValidInput(f.inputType, f.preset));
  if (misfit) {
    problems.push(`The read-only field "${misfit.label || 'Text'}" on page ${misfit.page + 1} does not match what it accepts. ${inputTypeHint(misfit.inputType)}.`);
  }
  return problems;
}

export async function openSendFlow(doc, { navigate }) {
  if (doc.sample) {
    toast('Sample documents cannot be signed. Create your own to try it', { icon: 'info' });
    return;
  }
  const problems = sendBlockers(doc);
  if (problems.length) {
    toast(problems[0], { icon: 'circleAlert', duration: 4000 });
    return;
  }

  try {
    await store.recordFingerprint(doc.id);
    await store.startSigning(doc.id);
    navigate(`#/doc/${doc.id}/sign`);
  } catch {
    toast('Could not start signing', { icon: 'triangleAlert' });
  }
}
