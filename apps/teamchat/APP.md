# Team Chat (`teamchat`)

Multi-workspace team messaging app with channels, pinned messages, and threads. Control via `desktop_app_run(app_id="teamchat", code)`.

## Exposed `app` API
- `app.store`: Underlying `Store` instance (channels, messages, threads, workspace state; inspect methods via `Object.getOwnPropertyNames(Object.getPrototypeOf(app.store))`).
- `app.workspaces` / `app.channels` / `app.profile`: Active workspaces, channels, and user profile.
