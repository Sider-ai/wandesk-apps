# Email (`email`)

Read mail, organize conversations and prepare drafts. Run JavaScript with `app_run(app_id="email", code)`.

Before using `db_sql` with `database="email"`, read [the database guide](help/database.md) and check relationships and revisions.

## Unified Command Registry

**L1 shortcuts** — `app.overview()`, `app.compose({ to, cc, subject, body })` and `await app.undo()` are available alongside `app.ui`, `app.drafts`, `app.settings` and `app.mailPath`.

**L2 discovery and execution**
- `app.commands()` returns `{ total, groups: { group: [ids] } }`.
- Pass a group, comma-separated groups such as `'mail,draft'`, `'all'` or `'*'` for `{ commands: [{ id, group, summary, args }] }`.
- A keyword matches IDs, groups, summaries and argument names, ignoring case.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.

## Constants & Direct-Build Reference (Zero-Probe)

- The initial folder is `inbox`. Other folder IDs are `starred`, `sent`, `drafts`, `snoozed`, `archive` and `trash`. Availability depends on the mailbox.
- Use `view.search` with an empty `query` to clear search. Outside search, pass a visible `mail.list` conversation's `messageId` to `mail.file`. Actions are `archive`, `trash`, `restore` and `unsnooze`, subject to the folder. `history.undo` reverses the latest move.
- Drafts are account-scoped in browser storage, newest first, up to 50. Supply at least one nonblank string among `to`, `cc`, `subject` and `body`. Updating `body` replaces rich formatting.
- `undoSend` defaults to 5 seconds and accepts 0, 5, 10, 20 or 30. `autoAdvance` defaults to false.
- Create a draft and open it by the returned `draftId` for review. Sending requires a separate user action.

```js
const { draftId } = await app.exec('draft.create', {
  to: 'team@example.com', subject: 'Review', body: 'Can we review this on Friday?'
});
return await app.exec('draft.open', { draftId });
```
