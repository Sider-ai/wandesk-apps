# Cap Table (`cap-table`)

Read `help/database.md` with `app_help(app_id="cap-table", topic="database")` before using `db_sql` with `database="cap-table"`. Check relationships and revision fields before writing. No open window is required.


Equity structure, option pool, stakeholder registry, and valuation manager. Control via `desktop_app_run(app_id="cap-table", code)`.

## Exposed `app` API
- `app.overview()`: Company metadata, share classes, stakeholders, securities, and valuations.
- `app.listStakeholders()` / `app.listShareClasses()` / `app.listSecurities()`
- `await app.addClass(input)` / `await app.addValuation(input)` / `await app.updateCompany(patch)`
- `app.store`: Full Cap Table store instance.
