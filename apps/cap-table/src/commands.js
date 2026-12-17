import { createCommandRegistry } from '../../../shared/command-registry.js';
import { ownershipByStakeholder, ownershipByClass } from './lib/captable.js';

export function createCommands(store) {
  const shortcuts = {
    store,
    overview: () => ({
      company: store.company || {},
      shareClasses: store.classes || [],
      stakeholders: (store.stakeholders || []).slice(0, 60),
      securities: (store.securities || []).slice(0, 60),
      valuations: store.company.valuations || [],
    }),
    listStakeholders: () => store.stakeholders || [],
    listShareClasses: () => store.classes || [],
    listSecurities: () => store.securities || [],
    addClass: (input) => store.addClass(input),
    addValuation: (input) => store.addValuation(input),
    updateCompany: (patch) => store.updateCompany(patch),
  };
  const registry = createCommandRegistry(add => {
    add('project.overview', 'Inspect the current workspace', {}, shortcuts.overview);
    add('view.current', 'Read the current route', {}, () => ({ hash: location.hash || '#/' }));
    const views = 'home cap-table stakeholders classes securities rounds exit attention reports history settings'.split(' ');
    add('view.open', 'Navigate to an app view', { view: views.join('|'), id: 'record ID for detail views?' }, ({ view, id }) => {
      if (!views.includes(view)) throw new Error('Unknown view');
      let path = view === 'home' ? '/' : '/' + view;
      if (id) {
        if (!['stakeholders'].includes(view)) throw new Error('This view has no record detail');
        path += '/' + encodeURIComponent(id);
      }
      location.hash = path;
      return { path };
    });

    const idArg = { id: 'string' };
    const dated = { date: 'YYYY-MM-DD' };
    const quantity = { ...dated, quantity: 'positive integer' };
    add('company.get', 'Read active company details', {}, () => ({ company: store.company }));
    add('company.update', 'Edit company metadata', { patch: '{name?,currency?,entityType?,jurisdiction?,incorporated?}' }, async ({ patch }) => {
      await shortcuts.updateCompany(patch);
      return { company: store.company };
    });
    for (const [group, key, name, fields] of [
      ['classes', 'shareClass', 'Class', { name: 'string', kind: 'common|preferred', authorized: 'integer?', pricePerShare: 'number?' }],
      ['stakeholders', 'stakeholder', 'Stakeholder', { name: 'string', kind: 'founder|investor|employee|advisor|entity', email: 'string?' }],
      ['plans', 'plan', 'Plan', { name: 'string', reserve: 'integer', adopted: 'YYYY-MM-DD?' }],
      ['securities', 'security', 'Security', {
        kind: 'shares|option|rsu|warrant|safe|note', stakeholderId: 'string', classId: 'string?', planId: 'string?',
        ...dated, quantity: 'integer?', pricePerShare: 'number?', strike: 'number?', principal: 'number?', valuationCap: 'number?',
      }],
    ]) {
      add(group + '.list', 'List company ' + group, {}, () => ({ [group]: store[group] }));
      add(group + '.get', 'Read a ' + key, idArg, ({ id }) => {
        const record = store[key](id);
        if (!record) throw new Error('Unknown ' + key);
        return { [key]: record };
      });
      add(group + '.add', 'Create a ' + key, fields, async input => ({ [key]: await store['add' + name](input) }));
      add(group + '.update', 'Edit a ' + key, { ...idArg, patch: fields }, async ({ id, patch }) => {
        await store['update' + name](id, patch);
        return { [key]: store[key](id) };
      });
      add(group + '.delete', 'Remove a ' + key, idArg, async ({ id }) => {
        if (!store[key](id)) throw new Error('Unknown ' + key);
        await store['delete' + name](id);
        return { recordId: id };
      });
    }
    add('valuations.list', 'Read valuation history', {}, () => ({ valuations: store.company.valuations }));
    add('valuations.add', 'Record fair market value', { ...dated, fmvPerShare: 'positive number' },
      async input => ({ valuation: await shortcuts.addValuation(input) }));
    add('valuations.delete', 'Remove a valuation', idArg, async ({ id }) => {
      if (!store.company.valuations.some(v => v.id === id)) throw new Error('Unknown valuation');
      await store.deleteValuation(id);
    });
    add('equity.ownership', 'Calculate ownership by holder and class', { base: 'diluted|outstanding', includePool: 'boolean?' }, options => ({
      holders: ownershipByStakeholder(store.db, options), classes: ownershipByClass(store.db, options),
    }));
    add('equity.resizePool', 'Set the authorized pool', { ...dated, size: 'integer' }, async args => ({ result: await store.resizePool(args) }));
    add('equity.split', 'Record a stock split', { ...dated, num: 'integer', den: 'integer' }, async args => ({ result: await store.recordSplit(args) }));
    for (const [method, description, extra] of [
      ['exerciseOption', 'Exercise an option grant', { classId: 'string?' }],
      ['exerciseWarrant', 'Exercise a warrant', {}],
      ['settleRSU', 'Settle a restricted stock unit award', { classId: 'string?' }],
      ['transferShares', 'Transfer or repurchase shares', { to: '{stakeholderId} or "company"', pricePerShare: 'number?' }],
    ]) {
      add('equity.' + method, description, { ...idArg, ...quantity, ...extra },
        async ({ id, ...input }) => ({ result: await store[method](id, input) }));
    }
  });
  return { ...shortcuts, ...registry };
}
