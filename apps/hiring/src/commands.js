import { createCommandRegistry } from '../../../shared/command-registry.js';
import { stagesFrom } from './core/pipeline.js';

export function createAppApi(store) {
  const api = {
    store,
    overview: () => ({
      companyName: store.state.settings?.companyName || '',
      jobCount: store.state.jobs.length,
      candidateCount: store.state.candidates.length,
      interviewCount: store.state.interviews.length,
      jobs: store.state.jobs.slice(0, 40),
      candidates: store.state.candidates.slice(0, 60),
    }),
    listJobs: () => store.state.jobs,
    addJob: (data) => store.addJob(data),
    updateJob: (id, patch) => store.updateJob(id, patch),
    deleteJob: (id) => store.deleteJob(id),
    listCandidates: () => store.state.candidates,
    addCandidate: (data) => store.addCandidate(data),
    updateCandidate: (id, patch) => store.updateCandidate(id, patch),
    moveStage: (id, stage) => store.moveStage(id, stage),
    advanceStage: (id) => store.advanceStage(id),
    rejectCandidate: (id, opts) => store.rejectCandidate(id, opts),
    addCandidateNote: (id, text) => store.addCandidateNote(id, text),
    scheduleInterview: (data) => store.scheduleInterview(data),
    addScorecard: (data) => store.addScorecard(data),
  };

  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Inspect the current workspace', {}, api.overview);

    add('job.list', 'List jobs', {},
      () => ({ jobs: store.state.jobs }));
    add('job.create', 'Create a job', { title: 'string', department: 'string?', location: 'string?', type: 'string?', workMode: 'string?', status: 'draft|open|closed?' },
      async (data) => ({ job: await store.addJob(data) }));
    add('job.update', 'Edit a job', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ job: await store.updateJob(id, patch) }));
    add('job.delete', 'Delete a job', { id: 'string' },
      async ({ id }) => { await store.deleteJob(id); return { deletedId: id }; });

    add('candidate.list', 'List candidates', {},
      () => ({ candidates: store.state.candidates }));
    add('candidate.create', 'Create a candidate', { name: 'string', jobId: 'string', email: 'string?', stage: 'string?', source: 'string?', tags: 'string[]?' },
      async (data) => ({ candidate: await store.addCandidate(data) }));
    add('candidate.update', 'Edit a candidate', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ candidate: await store.updateCandidate(id, patch) }));
    add('candidate.delete', 'Delete a candidate', { id: 'string' },
      async ({ id }) => { await store.deleteCandidate(id); return { deletedId: id }; });
    add('candidate.stages', 'List configured pipeline stages', {},
      () => ({ stages: stagesFrom(store.state.settings) }));
    add('candidate.advance', 'Advance candidate', { id: 'string' },
      async ({ id }) => ({ candidate: await store.advanceStage(id) }));
    add('candidate.move', 'Move candidate', { id: 'string', stage: 'stage key' },
      async ({ id, stage }) => ({ candidate: await store.moveStage(id, stage) }));
    add('candidate.restore', 'Restore candidate', { id: 'string' },
      async ({ id }) => ({ candidate: await store.restoreCandidate(id) }));
    add('candidate.reject', 'Reject candidate', { id: 'string', reason: 'string?', withdrawn: 'boolean?' },
      async ({ id, ...options }) => ({ candidate: await store.rejectCandidate(id, options) }));
    add('candidate.note', 'Add a candidate note', { id: 'string', text: 'string' },
      async ({ id, text }) => ({ event: await api.addCandidateNote(id, text) }));

    add('interview.list', 'List interviews', {},
      () => ({ interviews: store.state.interviews }));
    add('interview.create', 'Schedule an interview', { candidateId: 'string', date: 'YYYY-MM-DD', start: 'HH:mm', end: 'HH:mm', type: 'video|phone|onsite?' },
      async (data) => ({ interview: await api.scheduleInterview(data) }));
    add('interview.update', 'Edit an interview', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ interview: await store.updateInterview(id, patch) }));
    add('interview.delete', 'Delete an interview', { id: 'string' },
      async ({ id }) => { await store.deleteInterview(id); return { deletedId: id }; });

    add('scorecard.list', 'List scorecards', {},
      () => ({ scorecards: store.state.scorecards }));
    add('scorecard.create', 'Create a scorecard', { candidateId: 'string', author: 'string', recommendation: 'strong_yes|yes|no|strong_no', interviewId: 'string?', ratings: 'object?' },
      async (data) => ({ scorecard: await store.addScorecard(data) }));
    add('scorecard.update', 'Edit a scorecard', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ scorecard: await store.updateScorecard(id, patch) }));
    add('scorecard.delete', 'Delete a scorecard', { id: 'string' },
      async ({ id }) => { await store.deleteScorecard(id); return { deletedId: id }; });

    add('offer.list', 'List offers', {},
      () => ({ offers: store.state.offers }));
    add('offer.create', 'Create an offer', { candidateId: 'string', salary: 'number', currency: 'string?', startDate: 'YYYY-MM-DD?' },
      async (data) => ({ offer: await store.createOffer(data) }));
    add('offer.update', 'Edit an offer', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ offer: await store.updateOffer(id, patch) }));
    add('offer.delete', 'Delete an offer', { id: 'string' },
      async ({ id }) => { await store.deleteOffer(id); return { deletedId: id }; });

    const views = 'dashboard jobs pipeline candidates interviews offers onboarding reports'.split(' ');
    add('view.open', 'Navigate to a workspace view', { name: views },
      ({ name }) => {
        if (!views.includes(name)) throw new Error('Unknown view: ' + name);
        location.hash = '#/' + name;
        return { view: name };
      });
  });
  return { ...api, ...registry };
}
