# Shifts (`shifts`)

Run JavaScript with `app_run(app_id="shifts", code)`. For direct SQL without an open window, read [the database guide](help/database.md) before using `db_sql` with `database="shifts"`.

## Unified Command Registry

- **L1 shortcuts** remain available on `app`. Use `app.overview()` for a snapshot. Use `listEmployees()`, `addEmployee(data)`, `updateEmployee(id, patch)`, `deleteEmployee(id)`, `listShifts()`, `addShift(data)`, `updateShift(id, patch)`, `deleteShift(id)` and `app.store`.
- **L2 discovery** uses `app.commands()` for counts and grouped IDs, `app.commands('shift')` for group schemas, `app.commands('create')` for keyword search and `app.commands('*')` for all schemas.
- **L2 execution** uses `await app.exec(id, args)`. Pass named fields directly. Success returns `{ ok: true, id, ...result }` where `id` is the command ID. Unknown IDs throw with nearby suggestions.
- Use `project.overview` for a snapshot and `view.open` with `{ name }` to navigate. Its schema lists valid names.

## Constants & Direct-Build Reference (Zero-Probe)

- `employee.create` needs a name. `role` defaults to an empty string. `targetHours`, `maxHours` and `hourlyRate` default to null.
- `shift.create` requires a role label, local date (YYYY-MM-DD) and start and end times (HH:mm). `breakMinutes` defaults to 0. Omit `assigneeId` for an open shift or pass an active employee ID.
- Check overlaps with `shift.conflicts` using the same fields. `attendance.record` takes `shiftId` and `status` (`present|late|absent`).

```js
const { employee } = await app.exec('employee.create', { name: 'Alex' });
const shift = { assigneeId: employee.id, role: 'Cashier', date: '2027-01-11', start: '09:00', end: '17:00' };
return await app.exec('shift.create', shift);
```
