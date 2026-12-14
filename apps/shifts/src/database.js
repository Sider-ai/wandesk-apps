import { openSpace } from '../../../shared/space.js';

export const model = {
  tables: {
    employees: 'name role #targetHours #maxHours #hourlyRate email phone color !active createdAt',
    shifts: 'date start end role assigneeId note #breakMinutes createdAt',
    swaps: 'shiftId fromEmployeeId toEmployeeId reason status createdAt',
    attendance: 'shiftId clockIn clockOut #breakMinutes note',
    availability: 'employeeId',
    timesheets: '',
    availability_map: '',
  },
  children: {
    'timesheets.rows': 'attendance',
    'availability_map.rows': 'availability',
  },
  dictionaries: { timesheets:'shiftId', availability_map:'employeeId' },
  resolve: key => ({attendance:'timesheets', availability:'availability_map'})[key] ?? key,
  preference: key => key === 'settings',
};

export const database = openSpace(model);
