import { createCommandRegistry } from '../../../shared/command-registry.js';
import { currentRoute, navigate, parse } from './ui/router.js';
import { PRIORITIES, WORK_ORDER_STATUSES } from './core/status.js';
import { today, parseISODate, addDays } from './core/dates.js';
import { PROPERTY_TYPES } from './core/settings.js';
import { currentLease, leaseStatus, monthlyRent } from './core/leases.js';
import { COLLECTIONS } from './core/store.js';

function checkDate(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || today(parseISODate(day)) !== day) throw new Error('Expected YYYY-MM-DD');
}

export function createCommands(store) {
  const overview = () => ({
    settings: store.state.settings,
    properties: store.all('properties').slice(0, 50),
    tenants: store.all('tenants').slice(0, 50),
    leases: store.all('leases').slice(0, 50),
    maintenance: store.all('workOrders').slice(0, 50),
  });
  const getState = () => store.state;
  async function saveToCloud() {
    await store.flush();
    if (store.pendingCount() || store.state.error) throw new Error(store.state.error || 'Changes still pending');
    return true;
  }

  function get(collection, id) {
    const record = store.get(collection, id);
    if (!record) throw new Error('Unknown ' + collection + ' ID: ' + id);
    return record;
  }

  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Preview current records and settings', {}, overview);
    add('project.state', 'Read store state and sync status', {}, () => ({ state: getState() }));
    add('project.save', 'Flush pending changes', {}, async () => ({ saved: await saveToCloud() }));
    add('view.current', 'Read the current route', {}, () => ({ route: currentRoute() }));
    add('view.open', 'Navigate to an application route', { path: 'string, e.g. /properties' }, ({ path }) => {
      if (typeof path !== 'string' || !path.startsWith('/') || parse(path).name === 'not-found') throw new Error('Unknown route');
      navigate(path);
      return { path };
    });

    function records(group, collection, fields, { defaults, validate, save, remove } = {}) {
      add(group + '.list', 'List ' + collection, {}, () => ({ records: store.all(collection) }));
      add(group + '.get', 'Look up one record in ' + collection, { id: 'string' }, ({ id }) => ({ record: get(collection, id) }));
      if (!fields) return;

      async function write(data, previous) {
        for (const key of Object.keys(data)) {
          if (!Object.hasOwn(fields, key)) throw new Error('Unsupported field: ' + key);
        }
        const row = { ...(previous || defaults?.()), ...structuredClone(data) };
        validate(row);
        const record = save ? await save(row, previous, data) : store.put(collection, row);
        return { record };
      }
      add(group + '.create', 'Create a record in ' + collection, fields, (data) => write(data));
      add(group + '.update', 'Patch supplied fields in ' + collection, { id: 'string', ...fields }, ({ id, ...data }) => write(data, get(collection, id)));
      add(group + '.delete', 'Delete one record from ' + collection, { id: 'string' }, ({ id }) => {
        const row = get(collection, id);
        if (remove) remove(row);
        else store.remove(collection, id);
        return { deletedId: id };
      });
    }

    function deleteUnlinked(collection, field, id) {
      if (COLLECTIONS.some((name) => store.all(name).some((row) => row[field] === id))) throw new Error('Record still in use');
      store.remove(collection, id);
    }
    records('properties', 'properties', {
      name: 'string', type: PROPERTY_TYPES.map((t) => t.id).join(' | '), address: 'object?', description: 'string?', active: 'boolean?',
    }, {
      defaults: () => ({
        type: 'multi-family', address: {}, owners: [], bankAccountId: store.state.settings.accounting?.defaultBankId || '',
        reserve: 0, active: true, amenities: [], singleUnit: false,
      }),
      validate(row) {
        if (!row.name?.trim() || !PROPERTY_TYPES.some((t) => t.id === row.type)) throw new Error('Invalid property name or type');
      },
      remove: ({ id }) => deleteUnlinked('properties', 'propertyId', id),
    });
    records('units', 'units', { propertyId: 'string', name: 'string', beds: 'number?', baths: 'number?', sqft: 'number?', marketRent: 'integer cents?' }, {
      defaults: () => ({ beds: null, baths: null, sqft: null, marketRent: 0 }),
      validate(row) {
        get('properties', row.propertyId);
        if (row.id && get('units', row.id).propertyId !== row.propertyId) throw new Error('Cannot move a unit');
        if (!row.name?.trim() || !Number.isInteger(row.marketRent) || row.marketRent < 0) throw new Error('Invalid unit name or rent');
        if (store.all('units').some((u) => u.propertyId === row.propertyId && u.id !== row.id && u.name === row.name)) throw new Error('Duplicate unit name');
      },
      save(row) {
        const property = get('properties', row.propertyId);
        if (!row.id && property.singleUnit && store.all('units').some((u) => u.propertyId === property.id)) store.patch('properties', property.id, { singleUnit: false });
        return store.put('units', row);
      },
      remove: ({ id }) => deleteUnlinked('units', 'unitId', id),
    });
    records('tenants', 'tenants', { firstName: 'string', lastName: 'string?', company: 'string?' }, {
      defaults: () => ({ phones: [], emails: [] }),
      validate(row) {
        if (!row.firstName?.trim() && !row.company?.trim()) throw new Error('Tenant name required');
      },
      remove({ id }) {
        if (store.all('leases').some((l) => l.tenantIds?.includes(id))) throw new Error('Tenant has leases');
        deleteUnlinked('tenants', 'tenantId', id);
      },
    });
    records('leases', 'leases');
    records('maintenance', 'workOrders', {
      propertyId: 'string', unitId: 'string?', title: 'string', description: 'string?', dueDate: 'YYYY-MM-DD?',
      status: WORK_ORDER_STATUSES.join(' | '), priority: PRIORITIES.join(' | '),
    }, {
      defaults: () => ({ status: 'new', priority: 'normal', dueDate: addDays(today(), 7), entry: 'allowed', items: [] }),
      validate(row) {
        get('properties', row.propertyId);
        if (row.unitId && get('units', row.unitId).propertyId !== row.propertyId) throw new Error('Unit belongs to a different property');
        if (row.dueDate) checkDate(row.dueDate);
        if (!row.title?.trim() || !WORK_ORDER_STATUSES.includes(row.status) || !PRIORITIES.includes(row.priority)) throw new Error('Invalid work order');
        row.completedOn = ['completed', 'closed'].includes(row.status) ? row.completedOn || today() : null;
      },
      async save(row) {
        if (!row.id) row.number = await store.nextNumber('workOrders');
        return store.put('workOrders', row);
      },
    });
    add('properties.occupancy', 'List units with active leases', { id: 'property ID', date: 'YYYY-MM-DD?' }, ({ id, date = today() }) => {
      get('properties', id);
      checkDate(date);
      const units = store.all('units').filter((u) => u.propertyId === id);
      return { units: units.map((unit) => ({ unit, lease: currentLease(store, unit.id, date) })) };
    });
    add('leases.status', 'Calculate lease status and monthly rent', { id: 'lease ID', date: 'YYYY-MM-DD?' }, ({ id, date = today() }) => {
      checkDate(date);
      const lease = get('leases', id);
      return { status: leaseStatus(lease, date), rent: monthlyRent(lease, date) };
    });
  });
  return { store, overview, getState, saveToCloud, ...registry };
}
