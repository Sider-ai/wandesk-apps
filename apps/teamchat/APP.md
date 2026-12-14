# Team Chat (`teamchat`)

Read `help/database.md` with `app_help(app_id="teamchat", topic="database")` before using `db_sql` with `database="teamchat"`. Check relationships and revision fields before writing. No open window is required.


Multi-workspace team messaging app with channels, pinned messages, and threads. Control via `desktop_app_run(app_id="teamchat", code)`.

## Exposed `app` API
- `app.store`: Underlying `Store` instance (channels, messages, threads, workspace state; inspect methods via `Object.getOwnPropertyNames(Object.getPrototypeOf(app.store))`).
- `app.workspaces` / `app.channels` / `app.profile`: Active workspaces, channels, and user profile.
