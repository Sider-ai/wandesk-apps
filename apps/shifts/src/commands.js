import { createCommandRegistry } from '../../../shared/command-registry.js';
import { findConflicts } from './core/scheduling.js';

export function createAppApi(store) {
  const api = {
    store,
    overview: () => ({
      employees: (store.state.employees || []).slice(0, 60),
      shifts: (store.state.shifts || []).slice(0, 100),
      settings: store.state.settings || {},
    }),
    listEmployees: () => store.state.employees || [],
    addEmployee: (data) => store.addEmployee(data),
    updateEmployee: (id, patch) => store.updateEmployee(id, patch),
    deleteEmployee: (id) => store.deleteEmployee(id),
    listShifts: () => store.state.shifts || [],
    addShift: (data) => store.addShift(data),
    updateShift: (id, patch) => store.updateShift(id, patch),
    deleteShift: (id) => store.deleteShift(id),
  };

  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Inspect the current workspace', {}, api.overview);

    add('employee.list', 'List employees', {},
      () => ({ employees: store.state.employees }));
    add('employee.create', 'Create an employee', { name: 'string', role: 'string?', hourlyRate: 'number?', targetHours: 'number?', maxHours: 'number?' },
      async (data) => ({ employee: await store.addEmployee(data) }));
    add('employee.update', 'Edit an employee', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ employee: await store.updateEmployee(id, patch) }));
    add('employee.delete', 'Delete an employee', { id: 'string' },
      async ({ id }) => { await store.deleteEmployee(id); return { deletedId: id }; });

    add('shift.list', 'List shifts', {},
      () => ({ shifts: store.state.shifts }));
    add('shift.create', 'Create a shift', { date: 'YYYY-MM-DD', start: 'HH:mm', end: 'HH:mm', role: 'string', assigneeId: 'string?', breakMinutes: 'number?', note: 'string?' },
      async (data) => ({ shift: await store.addShift(data) }));
    add('shift.update', 'Edit a shift', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ shift: await store.updateShift(id, patch) }));
    add('shift.delete', 'Delete a shift', { id: 'string' },
      async ({ id }) => { await store.deleteShift(id); return { deletedId: id }; });
    add('shift.conflicts', 'Find overlapping assignments for a proposed shift', { date: 'YYYY-MM-DD', start: 'HH:mm', end: 'HH:mm', assigneeId: 'string', id: 'exclude shift ID?' },
      (shift) => ({ conflicts: findConflicts(shift, store.state.shifts) }));
    add('shift.copyWeek', 'Copy a week of shifts', { fromDate: 'YYYY-MM-DD', toDate: 'YYYY-MM-DD' },
      ({ fromDate, toDate }) => store.copyWeek(fromDate, toDate));

    add('role.list', 'List roles', {},
      () => ({ roles: store.state.settings.roles }));
    add('role.create', 'Create a role', { name: 'string', color: 'string?' },
      async (data) => ({ role: await store.addRole(data) }));
    add('role.update', 'Edit a role', { id: 'string', patch: 'object' },
      async ({ id, patch }) => ({ role: await store.updateRole(id, patch) }));
    add('role.delete', 'Delete a role', { id: 'string' },
      async ({ id }) => { await store.deleteRole(id); return { deletedId: id }; });
    add('attendance.list', 'Read attendance by shift', {},
      () => ({ attendance: store.state.attendance }));
    add('attendance.record', 'Record attendance', { shiftId: 'string', status: 'present|late|absent', clockIn: 'HH:mm?', clockOut: 'HH:mm?' },
      async ({ shiftId, ...entry }) => ({ attendance: await store.recordAttendance(shiftId, entry) }));
    add('swap.list', 'List swap requests', {},
      () => ({ swaps: store.state.swaps }));
    add('swap.request', 'Request a shift swap', { shiftId: 'string', toEmployeeId: 'string', reason: 'string?' },
      async (data) => ({ swap: await store.requestSwap(data) }));
    add('swap.approve', 'Approve a swap request', { id: 'string' },
      async ({ id }) => ({ swap: await store.approveSwap(id) }));
    add('swap.decline', 'Decline a swap request', { id: 'string' },
      async ({ id }) => ({ swap: await store.declineSwap(id) }));
    add('swap.cancel', 'Cancel a swap request', { id: 'string' },
      async ({ id }) => ({ swap: await store.cancelSwap(id) }));

    const views = 'dashboard schedule team availability swaps attendance reports'.split(' ');
    add('view.open', 'Navigate to a workspace view', { name: views },
      ({ name }) => {
        if (!views.includes(name)) throw new Error('Unknown view: ' + name);
        location.hash = '#/' + name;
        return { view: name };
      });
  });
  return { ...api, ...registry };
}
