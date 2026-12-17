# Team Chat (`teamchat`)

Use `app_run(app_id="teamchat", code)` in the open app.
For direct database access, read `help/database.md` via `app_help(app_id="teamchat", topic="database")` before using `db_sql` with `database="teamchat"`.

## Unified Command Registry

- L1 shortcuts remain available directly on `app`.
- L2 discovery with `app.commands()` returns `{ total, groups: { group: [ids] } }`.
- Pass one group, comma-separated groups such as `'workspace,channel'`, `'all'` or `'*'` for `{ commands: [{ id, group, summary, args }] }`.
- Other keywords search IDs, groups, summaries and argument names without regard to case.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.
- Groups include `workspace`, `channel`, `message`, `thread`, `view`, `profile`, `export`.

## L1 shortcuts

Use `app.overview()` for the active selection and counts. The live getters `app.workspaces`, `app.channels` and `app.profile` follow changes in `app.store`.

## Constants & Direct-Build Reference (Zero-Probe)

- First launch creates `Personal`. New workspaces open `general`. A new channel opens immediately and its trimmed name must be unique in that workspace.
- Messages use the open channel. Pass its ID as `channelId` to guard against a switch. Supply nonblank `text` or a nonempty `files` array.
- `parent` defaults to `null`. Use a root message ID for replies. Deleting a root also deletes its replies.
- Writes persist as you await them. `export.workspace` writes JSON under `teamchat/archives`.
- In one run, create a workspace, post to its default channel and reply using the returned ID.

```js
await app.exec('workspace.create', { name: 'Launch' });
const { message } = await app.exec('message.send', { text: 'Release checklist' });
return await app.exec('message.send', { parent: message.id, text: 'Review the build' });
```
