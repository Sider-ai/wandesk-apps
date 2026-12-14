import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    jobs: 'title department location type workMode description #salaryMin #salaryMax currency status createdAt',
    candidates: 'name email phone jobId stage status source link notes createdAt stageChangedAt',
    interviews: 'candidateId jobId date start end type location meetingLink notes createdAt',
    scorecards: 'candidateId interviewId jobId author recommendation notes createdAt',
    offers: 'candidateId jobId #salary currency #bonus equity startDate expires notes status sentAt signerName createdAt signedAt resolvedAt',
    plans: '',
    onboarding: 'candidateId startDate',
    history: 'stage at from to',
    attachments: 'name path #size',
  },
  children: {
    'candidates.history': 'history',
    'candidates.attachments': 'attachments',
    'plans.rows': 'onboarding',
  },
  dictionaries: { plans:'candidateId' },
  resolve: key => key === 'onboarding' ? 'plans' : key,
  preference: key => key === 'settings',
};

export const database = openSpace(model);
