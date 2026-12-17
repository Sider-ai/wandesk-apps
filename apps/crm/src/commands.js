import { createCommandRegistry } from '../../../shared/command-registry.js';
import { stageSummary, forecastByMonth } from './lib/forecast.js';
import { CONTACT_STATUSES, ACTIVITY_TYPES } from './lib/statuses.js';

const views = 'home pipeline leads followups companies activity forecast settings'.split(' ');
const byId = { id: 'string' };

export function createAppApi(store) {
  const api = {
    store,
    overview: () => ({
      stages: store.stages().map((s) => ({ id: s.id, name: s.name ?? s.label })),
      counts: {
        companies: store.companies.length,
        contacts: store.contacts.length,
        deals: store.deals.length,
        activities: store.activities.length,
        tasks: store.tasks.length,
      },
      companies: store.companies.slice(0, 50),
      contacts: store.contacts.slice(0, 50),
      deals: store.deals.slice(0, 50),
    }),
    listCompanies: () => store.companies,
    addCompany: (data) => store.addCompany(data),
    updateCompany: (id, patch) => store.updateCompany(id, patch),
    deleteCompany: (id) => store.deleteCompany(id),
    listContacts: () => store.contacts,
    addContact: (data) => store.addContact(data),
    updateContact: (id, patch) => store.updateContact(id, patch),
    deleteContact: (id) => store.deleteContact(id),
    listDeals: () => store.deals,
    addDeal: (data) => store.addDeal(data),
    updateDeal: (id, patch) => store.updateDeal(id, patch),
    moveDeal: (id, stage) => store.moveDeal(id, stage),
    deleteDeal: (id) => store.deleteDeal(id),
    addActivity: (data) => store.addActivity(data),
    addTask: (data) => store.addTask(data),
  };
  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Inspect the current workspace', {}, api.overview);
    add('view.open', 'Open an application page', { page: views.join('|') }, ({ page }) => {
      if (!views.includes(page)) throw new Error('Unknown page');
      location.hash = '#/' + (page === 'home' ? '' : page);
      return { page };
    });
    add('project.sync', 'Retry pending cloud writes and report conflicts', {}, () => store.syncNow());

    const entities = [
      ['company', 'companies', { name: 'string', industry: 'string?', website: 'string?', size: 'string?' }],
      ['contact', 'contacts', { name: 'string', companyId: 'string?', email: 'string?', phone: 'string?', title: 'string?', status: CONTACT_STATUSES.map(s => s.value).join('|') + '?' }],
      ['deal', 'deals', { name: 'string', value: 'number?', stage: 'stage ID?', contactId: 'string?', companyId: 'string?', expectedClose: 'YYYY-MM-DD?', billing: 'one-time|monthly|annual?', term: 'months?' }],
      ['activity', 'activities', { summary: 'string', type: ACTIVITY_TYPES.map(t => t.value).join('|') + '?', date: 'YYYY-MM-DD?', contactId: 'string?', companyId: 'string?', dealId: 'string?' }],
      ['task', 'tasks', { title: 'string', due: 'YYYY-MM-DD?', contactId: 'string?', dealId: 'string?' }],
    ];
    function checkStage(stage) {
      if (!store.stages().some(s => s.id === stage)) throw new Error('Unknown pipeline stage');
    }
    for (const [group, collection, fields] of entities) {
      const suffix = group[0].toUpperCase() + group.slice(1);
      const schema = group === 'task' ? fields : { ...fields, notes: 'string?' };
      if (fields.name) schema.tags = 'string[]?';
      const check = (data) => {
        if ('id' in data) throw new Error('Record IDs cannot be changed');
        if (group === 'deal' && 'stage' in data) checkStage(data.stage);
        if (group === 'contact' && 'status' in data && !CONTACT_STATUSES.some(s => s.value === data.status)) throw new Error('Unknown contact status');
        if (group === 'activity' && 'type' in data && !ACTIVITY_TYPES.some(t => t.value === data.type)) throw new Error('Unknown activity type');
      };
      const find = (id) => {
        const record = store[collection].find(r => r.id === id);
        if (!record) throw new Error('Unknown ' + group);
        return record;
      };
      add(group + '.list', 'List ' + collection, {}, () => ({ [collection]: store[collection] }));
      add(group + '.get', 'Find a ' + group, byId, ({ id }) => ({ [group]: find(id) }));
      add(group + '.add', 'Create a ' + group, schema, async data => {
        check(data);
        const required = fields.name ? 'name' : fields.summary ? 'summary' : 'title';
        if (!data[required]?.trim()) throw new Error('Missing ' + required);
        return { [group]: await api['add' + suffix](data) };
      });
      add(group + '.update', 'Edit a ' + group, { ...byId, patch: 'partial ' + group }, async ({ id, patch }) => {
        find(id);
        check(patch);
        return { [group]: await store['update' + suffix](id, patch) };
      });
      add(group + '.delete', 'Move a ' + group + ' to trash', byId, async ({ id }) => {
        find(id);
        return { trash: await store['delete' + suffix](id) };
      });
    }
    add('task.toggle', 'Complete or reopen a task', { ...byId, done: 'boolean' }, async ({ id, done }) => {
      if (typeof done !== 'boolean') throw new Error('Expected done');
      const task = await store.toggleTask(id, done);
      if (!task) throw new Error('Unknown task');
      return { task };
    });
    add('pipeline.stages', 'Get configured stages and probabilities', {}, () => ({ stages: store.stages() }));
    add('pipeline.move', 'Move or close a deal', { ...byId, stage: 'stage ID' }, async ({ id, stage }) => {
      checkStage(stage);
      const deal = await api.moveDeal(id, stage);
      if (!deal) throw new Error('Unknown deal');
      return { deal };
    });
    add('pipeline.summary', 'Contract values by stage', {}, () => ({
      stages: stageSummary(store.deals, store.settings.stageProbabilities, store.stages()),
    }));
    add('pipeline.forecast', 'Forecast monthly revenue', { from: 'YYYY-MM?', months: 'integer 1-120?' }, ({ from, months = 6 }) => {
      if (!Number.isInteger(months) || months < 1 || months > 120) throw new Error('Invalid month count');
      return { rows: forecastByMonth(store.deals, { from, months, overrides: store.settings.stageProbabilities, stages: store.stages() }) };
    });
  });
  return { ...api, ...registry };
}
