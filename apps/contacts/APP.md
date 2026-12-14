# Contacts (`contacts`)

Read `help/database.md` with `app_help(app_id="contacts", topic="database")` before using `db_sql` with `database="contacts"`. Check relationships and revision fields before writing. No open window is required.


Address book and CRM contact directory supporting batch import, tags, and search. Control via `desktop_app_run(app_id="contacts", code)`.

## Exposed `app` API
- `app.listContacts()`: List all contacts.
- `app.getContact(id)`: Fetch a contact by ID.
- `await app.saveContact(contact)` / `await app.saveMany(contacts)`: Create or batch-save contacts (`{ firstName, lastName, company, title, emails: [{ value, label }], phones: [{ value, label }], tags: [] }`).
- `await app.deleteContact(id)`: Delete a contact.

## Golden Pattern
```js
await app.saveMany([
  { firstName: 'Alex', lastName: 'Chen', company: 'Star Tech', title: 'VP Product', emails: [{ value: 'alex@star.example', label: 'work' }], phones: [{ value: '+1-555-0101', label: 'mobile' }], tags: ['VIP'] },
]);
return { total: app.listContacts().length };
```
