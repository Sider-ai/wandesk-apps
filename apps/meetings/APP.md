# Meetings (`meetings`)

Instant browser video meetings and join-link management. Control via `desktop_app_run(app_id="meetings", code)`.

## Exposed `app` API
- `await app.startInstantMeeting()`: Start a new meeting immediately.
- `app.openPrejoin({ mode: 'join', code })`: Open the pre-join screen for a meeting code.
- `app.goHome()`: Return to the meetings home screen.
