# Email (`email`)

Read `help/database.md` with `app_help(app_id="email", topic="database")` before using `db_sql` with `database="email"`. Check relationships and revision fields before writing. No open window is required.


Cloud email client supporting inbox, drafts, and rich-text composition. Control via `desktop_app_run(app_id="email", code)`.

## Exposed `app` API
- `app.compose({ to, cc?, subject, body })`: Open the composer pre-filled with recipient, subject, and body (auto-saved as a draft).
- `app.drafts`: Drafts store.
- `app.ui` / `app.settings` / `app.mailPath`: UI and account settings instances.

## Golden Pattern
```js
app.compose({
  to: 'ceo@company.example',
  subject: 'Q4 Review & Budget Summary',
  body: 'Hi team, attached is our Q4 review and next-quarter budget summary.',
});
return { ok: true };
```
