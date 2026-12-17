import { createCommandRegistry } from '../../../shared/command-registry.js';

export function createCommands(store) {
  const shortcuts = {
    store,
    overview: () => ({
      currency: store.settings.currency || 'USD',
      contractCount: store.contracts.length,
      contactCount: store.contacts.length,
      contracts: store.contracts.slice(0, 50),
      contacts: store.contacts.slice(0, 50),
    }),
    listContracts: () => store.contracts,
    addContract: (data) => store.addContract(data),
    updateContract: (id, patch) => store.updateContract(id, patch),
    deleteContract: (id) => store.deleteContract(id),
    addObligations: (contractId, list) => store.addObligations(contractId, list),
    setObligation: (contractId, obligationId, patch) => store.setObligation(contractId, obligationId, patch),
    recordDecision: (contractId, data) => store.recordDecision(contractId, data),
    listContacts: () => store.contacts,
    addContact: (data) => store.addContact(data),
    updateContact: (id, patch) => store.updateContact(id, patch),
  };
  const registry = createCommandRegistry(add => {
    add('project.overview', 'Inspect the current workspace', {}, shortcuts.overview);
    add('view.current', 'Read the current route', {}, () => ({ hash: location.hash || '#/' }));
    const views = 'home contracts renewals contacts obligations settings'.split(' ');
    add('view.open', 'Navigate to an app view', { view: views.join('|'), id: 'record ID for detail views?' }, ({ view, id }) => {
      if (!views.includes(view)) throw new Error('Unknown view');
      let path = view === 'home' ? '/' : '/' + view;
      if (id) {
        if (!['contracts', 'contacts'].includes(view)) throw new Error('This view has no record detail');
        path += '/' + encodeURIComponent(id);
      }
      location.hash = path;
      return { path };
    });

    const idArg = { id: 'string' };
    for (const [group, key, name, fields] of [
      ['contracts', 'contract', 'Contract', {
        title: 'string', contactId: 'string?', type: 'service|vendor|nda|employment|lease|license|other',
        status: 'active|draft|terminated', billing: 'one-time|monthly|quarterly|annual',
        currency: 'ISO currency?', value: 'number?', startDate: 'YYYY-MM-DD?', endDate: 'YYYY-MM-DD?',
        autoRenew: 'boolean?', noticeDays: 'number?', termMonths: 'number?', notes: 'string?',
      }],
      ['contacts', 'contact', 'Contact', { name: 'string', email: 'string?', company: 'string?', role: 'string?', phone: 'string?', notes: 'string?' }],
    ]) {
      add(group + '.list', 'List active ' + group, {}, () => ({ [group]: store[group] }));
      add(group + '.get', 'Find a ' + key, idArg, ({ id }) => {
        const record = store[key + 'ById'](id);
        if (!record) throw new Error('Unknown ' + key);
        return { [key]: record };
      });
      add(group + '.add', 'Create a ' + key, fields, async data => {
        if (data.id) throw new Error('New records receive generated IDs');
        return { [key]: await store['add' + name](data) };
      });
      add(group + '.update', 'Edit a ' + key, { ...idArg, patch: fields }, async ({ id, patch }) =>
        ({ [key]: await store['update' + name](id, patch) }));
      for (const action of ['delete', 'restore']) {
        add(group + '.' + action, action + ' a ' + key + ' via trash', idArg, async ({ id }) => {
          if (!await store[action + name](id)) throw new Error('Cannot ' + action + ' this ' + key);
          return { recordId: id };
        });
      }
    }
    const parent = { contractId: 'string' };
    const child = { ...parent, obligationId: 'string' };
    add('obligations.list', 'Read contract duties', parent, ({ contractId }) => {
      const contract = store.contractById(contractId);
      if (!contract) throw new Error('Unknown contract');
      return { obligations: contract.obligations };
    });
    add('obligations.add', 'Append contract duties', { ...parent, list: '[{text,due?,owner?,repeat?}]' }, async ({ contractId, list }) => {
      if (!list?.length || list.some(item => !item.text?.trim())) throw new Error('Each duty needs text');
      return { obligations: await shortcuts.addObligations(contractId, list) };
    });
    add('obligations.update', 'Edit or complete a duty', { ...child, patch: '{text?,due?,done?,owner?,repeat?}' }, async ({ contractId, obligationId, patch }) => {
      if (!store.contractById(contractId)?.obligations.some(o => o.id === obligationId)) throw new Error('Unknown obligation');
      await shortcuts.setObligation(contractId, obligationId, patch);
    });
    add('obligations.delete', 'Remove a duty', child, async ({ contractId, obligationId }) => {
      const removed = await store.deleteObligation(contractId, obligationId);
      if (!removed) throw new Error('Unknown obligation');
      return removed;
    });
    add('decisions.record', 'Record a renewal decision', {
      ...parent, kind: 'notice-given|renewing|not-renewing|snoozed', note: 'string?', until: 'YYYY-MM-DD?',
    }, async ({ contractId, ...decision }) => ({ contract: await shortcuts.recordDecision(contractId, decision) }));
    add('decisions.clear', 'Clear the renewal decision', parent, async ({ contractId }) => ({ contract: await store.clearDecision(contractId) }));
    add('trash.list', 'List deleted items', {}, () => ({ entries: store.trashEntries() }));
  });
  return { ...shortcuts, ...registry };
}
