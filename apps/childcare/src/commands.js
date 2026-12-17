import { createCommandRegistry } from '../../../shared/command-registry.js';
import { currentRoute, navigate, parse } from './ui/router.js';
import { today, parseISODate } from './core/dates.js';
import { app, isManager } from './app.js';
import { ROOM_COLORS, sortRooms, STUDENT_STATUSES } from './core/people.js';
import { attendanceName, checkIn, checkOut, markAbsent, statusOf, studentRecordId } from './core/attendance.js';

function checkDate(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || today(parseISODate(day)) !== day) throw new Error('Expected YYYY-MM-DD');
}

export function createCommands(store) {
  const overview = () => ({
    settings: store.state.settings,
    children: store.all('students').slice(0, 50),
    rooms: store.all('rooms').slice(0, 30),
    staff: store.all('staff').slice(0, 30),
    attendance: store.all(attendanceName(today())).slice(0, 50),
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
    add('view.open', 'Navigate to an application route', { path: 'string, e.g. /children' }, ({ path }) => {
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

    records('staff', 'staff');
    records('rooms', 'rooms', { name: 'string', capacity: 'integer?', ratio: 'integer?', ageRange: 'string?' }, {
      defaults() {
        const order = store.all('rooms').length;
        return { order, color: ROOM_COLORS[order % ROOM_COLORS.length], ratio: 0, capacity: 0, ageRange: '' };
      },
      validate(row) {
        if (!row.name?.trim() || ![row.capacity, row.ratio].every((n) => Number.isInteger(n) && n >= 0)) throw new Error('Invalid room name, capacity or ratio');
      },
      remove({ id }) {
        if (store.all('students').some((s) => s.roomId === id) || store.all('staff').some((s) => s.roomIds?.includes(id))) throw new Error('Room is in use');
        store.remove('rooms', id);
      },
    });
    records('children', 'students', {
      firstName: 'string', lastName: 'string', preferredName: 'string?', roomId: 'room ID or null',
      status: STUDENT_STATUSES.map((s) => s.id).join(' | '), birthday: 'YYYY-MM-DD?', schedule: 'weekday numbers 0-6[]?',
    }, {
      defaults: () => ({
        status: 'active', roomId: sortRooms(store.all('rooms'))[0]?.id || null,
        schedule: [1, 2, 3, 4, 5], plans: [], doctor: {}, inquiry: {},
      }),
      validate(row) {
        if (!row.firstName?.trim() || !row.lastName?.trim()) throw new Error('First and last name required');
        if (!STUDENT_STATUSES.some((s) => s.id === row.status)) throw new Error('Invalid enrollment status');
        if (row.birthday) checkDate(row.birthday);
        if (row.roomId) get('rooms', row.roomId);
        if (!Array.isArray(row.schedule) || !row.schedule.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) throw new Error('Invalid schedule');
      },
      remove({ id }) {
        store.remove('students', id);
        for (const g of store.all('guardians')) {
          if (g.studentIds?.includes(id)) store.patch('guardians', g.id, { studentIds: g.studentIds.filter((s) => s !== id) });
        }
      },
    });
    async function openDay(day) {
      checkDate(day);
      const name = attendanceName(day);
      await store.open([name]);
      return name;
    }
    add('attendance.list', 'Load attendance for one day', { day: 'YYYY-MM-DD?' }, async ({ day = today() }) => ({
      records: store.all(await openDay(day)),
    }));
    for (const [action, run] of [['checkIn', checkIn], ['checkOut', checkOut], ['absent', markAbsent]]) {
      add('attendance.' + action, 'Record child attendance: ' + action, {
        studentId: 'child ID', day: 'YYYY-MM-DD?', at: 'HH:mm?', by: 'string?', note: 'string?',
      }, async ({ studentId, day = today(), at, by, note }) => {
        const name = await openDay(day);
        const child = get('students', studentId);
        const record = store.get(name, studentRecordId(studentId));
        if (at !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) throw new Error('Invalid time');
        if ((statusOf(record) === 'in') !== (action === 'checkOut')) throw new Error('Invalid attendance transition');
        if (action === 'absent' && record?.events.length) throw new Error('Child already attended');
        return { record: run(store, day, studentId, { roomId: child.roomId, at, by, note }) };
      });
    }
  });
  async function exec(id, args) {
    if (app.kioskLock || !isManager()) throw new Error('Manager access required');
    return registry.exec(id, args);
  }
  return { store, overview, getState, saveToCloud, commands: registry.commands, exec };
}
