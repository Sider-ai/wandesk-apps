# API Client (`api-client`)

Organize and send HTTP requests with `app_run(app_id="api-client", code)`.

## Unified Command Registry

- L1 shortcuts include `app.overview()`, `app.listCollections()`, `app.listEnvironments()` and `app.listHistory()` (latest 50). `await app.saveToCloud()` flushes saved workspace changes and reports sync status. Editor drafts remain separate.
- The original workspace and controller remain available as `app.ws` and `app.app`. There is no workspace-wide undo or redo.
- L2 discovery via `app.commands()` returns `{total, groups: {group: [ids]}}`.
- Pass a group, comma-separated groups such as `"collection,request"`, `"all"` or `"*"` for `{commands: [{id, group, summary, args}]}`. Keywords match IDs, groups, summaries and argument names.
- `await app.exec(id, args)` returns `{ok: true, id, ...result}`. Unknown IDs suggest nearby commands.

## Constants & Direct-Build Reference (Zero-Probe)

- The method menu offers GET (default), POST, PUT, PATCH, DELETE, HEAD and OPTIONS. URLs default to empty. Redirects and URL encoding default to enabled, with `timeoutMs: 0`.
- Headers and query params are arrays of `{key, value, enabled}` pairs. Entries default to enabled. Auth defaults to `inherit` and also supports `none`, `bearer`, `basic`, `apikey`, `oauth2` and `awsv4`.
- Body modes are `none` (default), `form`, `urlencoded`, `raw`, `binary` and `graphql`. For raw bodies use a string in `raw` and a `rawType` of `json` (default), `text`, `javascript`, `html` or `xml`.
- Pass the returned `collectionId` to `request.create`. Omit `parentId` for the collection root or supply a folder ID. Use `environment.select` with `{environmentId}` or null for the ID to clear it.
- Create and open a saved request in one run. Only `request.send` with `{requestId}` sends the current draft and records history.

```js
const { collectionId } = await app.exec('collection.create', { name: 'Examples' });
const { requestId } = await app.exec('request.create', {
  collectionId, name: 'Read example', method: 'GET', url: 'https://example.com/'
});
return await app.exec('request.open', { requestId });
```
