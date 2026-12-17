import { createCommandRegistry } from '../../../shared/command-registry.js';
import { currentRoute, navigate, parse } from './ui/router.js';
import { today, parseISODate } from './core/dates.js';
import { assignVehicle, deleteFuel, recordMeter, saveFuel } from './core/actions.js';
import { unitPrice } from './core/fuel.js';
import { COLLECTIONS } from './core/schema.js';

function checkDate(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || today(parseISODate(day)) !== day) throw new Error('Expected YYYY-MM-DD');
}

export function createCommands(store) {
  const overview = () => ({
    settings: store.state.settings,
    vehicles: store.all('vehicles').slice(0, 50),
    drivers: store.all('contacts').slice(0, 50),
    maintenance: store.all('serviceEntries').slice(0, 50),
    fuel: store.all('fuel').slice(0, 50),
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
    add('view.open', 'Navigate to an application route', { path: 'string, e.g. /vehicles' }, ({ path }) => {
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

    records('service', 'serviceEntries');
    records('assignments', 'assignments');
    records('contacts', 'contacts', { firstName: 'string', lastName: 'string?', email: 'string?', phone: 'string?' }, {
      defaults: () => ({ archived: false }),
      validate(row) {
        if (!row.firstName?.trim()) throw new Error('First name required');
      },
      remove({ id }) {
        if (store.all('assignments').some((a) => a.contactId === id)) throw new Error('Driver has assignments');
        store.remove('contacts', id);
      },
    });
    records('vehicles', 'vehicles', {
      name: 'string', plate: 'string?', vin: 'string?', make: 'string?', model: 'string?', year: 'integer?',
      status: 'vehicle status ID?', type: 'vehicle type?', fuelType: 'string?', notes: 'string?', archived: 'boolean?',
    }, {
      defaults() {
        const s = store.state.settings;
        return { status: s.vehicleStatuses[0]?.id || 'active', type: s.vehicleTypes[0], ownership: 'owned', meterUnit: s.units.distance, labels: [], archived: false };
      },
      validate(row) {
        if (!row.name?.trim()) throw new Error('Vehicle name required');
        if (!store.state.settings.vehicleStatuses.some((s) => s.id === row.status)) throw new Error('Invalid vehicle status');
      },
      remove({ id }) {
        if (COLLECTIONS.some((name) => store.all(name).some((row) => row.vehicleId === id))) throw new Error('Vehicle has linked records. Archive it instead.');
        store.remove('vehicles', id);
      },
    });
    add('vehicles.assign', 'Assign a driver to a vehicle', { vehicleId: 'string', contactId: 'string', start: 'YYYY-MM-DD?' }, ({ vehicleId, contactId, start = today() }) => {
      get('vehicles', vehicleId);
      get('contacts', contactId);
      checkDate(start);
      return { record: assignVehicle(store, { vehicleId, contactId, start }, today()) };
    });
    add('vehicles.meter', 'Record a meter reading', { vehicleId: 'string', value: 'number', date: 'YYYY-MM-DD?' }, ({ vehicleId, value, date = today() }) => {
      get('vehicles', vehicleId);
      checkDate(date);
      if (!Number.isFinite(value) || value < 0) throw new Error('Invalid reading');
      return { record: recordMeter(store, { vehicleId, value, date }) };
    });
    records('fuel', 'fuel', { vehicleId: 'string', volume: 'number', total: 'integer cents', meter: 'number?', date: 'YYYY-MM-DD?', kind: 'fuel | charge' }, {
      defaults: () => ({ date: today(), partial: false, reset: false, attachments: [] }),
      validate(row) {
        const vehicle = get('vehicles', row.vehicleId);
        checkDate(row.date);
        if (row.meter != null && (!Number.isFinite(row.meter) || row.meter < 0)) throw new Error('Invalid meter');
        row.kind ??= vehicle.fuelType === 'Electric' ? 'charge' : 'fuel';
        if (!['fuel', 'charge'].includes(row.kind) || !Number.isFinite(row.volume) || row.volume <= 0 || !Number.isInteger(row.total) || row.total < 0) throw new Error('Invalid fuel entry');
        row.price = unitPrice(row.total, row.volume);
      },
      save: (row) => saveFuel(store, row),
      remove: ({ id }) => deleteFuel(store, id),
    });
  });
  return { store, overview, getState, saveToCloud, ...registry };
}
