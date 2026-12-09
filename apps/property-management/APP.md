# Property Management (`property-management`)

Rental property manager for properties, tenants, leases, rent invoices, and maintenance requests. Control via `desktop_app_run(app_id="property-management", code)`.

## Exposed `app` API
- `app.overview()`: Properties, tenants, leases, and maintenance tickets.
- `app.getState()` / `app.store`: Full state and store instance.
