# Property Management (`property-management`)

Read `help/database.md` with `app_help(app_id="property-management", topic="database")` before using `db_sql` with `database="property-management"`. Check relationships and revision fields before writing. No open window is required.


Rental property manager for properties, tenants, leases, rent invoices, and maintenance requests. Control via `desktop_app_run(app_id="property-management", code)`.

## Exposed `app` API
- `app.overview()`: Properties, tenants, leases, and maintenance tickets.
- `app.getState()` / `app.store`: Full state and store instance.
