/** The status to show for a survey's index entry, right now. */
export function surveyStatus(meta, now = Date.now()) {
  const status = (meta && meta.status) || 'draft';
  return status === 'open' && meta.openUntil && now >= meta.openUntil ? 'closed' : status;
}
