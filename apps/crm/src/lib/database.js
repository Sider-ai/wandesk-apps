import { openSpace } from '../../../../shared/space.js';

export const model = {
  tables: {
    companies: 'name industry website size notes #createdAt',
    contacts: 'name title email phone companyId source status notes #createdAt',
    deals: 'name #value stage contactId companyId expectedClose notes #createdAt #updatedAt #closedAt closeReason closeReasonNote #confidence billing #term',
    activities: 'type date summary notes contactId companyId dealId #createdAt',
    tasks: 'title due dueTime !done #doneAt contactId dealId #createdAt templateId spawnedId',
    templates: 'name subject body #createdAt',
    attachments: 'name path #size type contactId companyId dealId #uploadedAt',
    trash: 'kind #at name',
    backup: '#at reason',
    deal_contacts: 'contactId role',
    stage_history: 'stage #at',
    repeats: '#every unit',
  },
  children: {'deals.contacts':'deal_contacts','deals.stageHistory':'stage_history','tasks.repeat':'repeats'},
  resolve: key => key.split(':')[1],
  preference: key => key.includes(':settings:'),
};

export function crmDatabase() {
  const space = openSpace(model);
  return {
    ready: () => space.ready(),
    async get(key) {
      const value = await space.get(key);
      return value == null ? null : JSON.stringify(value);
    },
    save: entries => space.set(entries.map(([key,payload]) => ({key,value:JSON.parse(payload)}))),
    set: (key, payload) => space.set(key, JSON.parse(payload)),
  };
}
