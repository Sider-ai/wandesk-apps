import { toast } from './toast.js';
import { store } from '../lib/store.js';
import { sendBlockers } from '../lib/model.js';
export { sendBlockers };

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
