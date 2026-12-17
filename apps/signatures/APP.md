# Signatures (`signatures`)

## Unified Command Registry

Use `app_run(app_id="signatures", code)`. L1 shortcuts remain available alongside L2 commands.
- `app.commands()` returns the total and IDs by group. Pass a group, comma-separated groups, a keyword, or `"*"` for schemas.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. The outer ID identifies the command. Unknown IDs throw with nearby suggestions.
- Use `project.overview` to inspect data and `view.open` to navigate. Read the current hash with `view.current`.

## L1 shortcuts

`app.overview()`, `app.listDocuments()`, `app.listTemplates()` and `app.store` remain available.

## Constants & Direct-Build Reference (Zero-Probe)

- Pass raw base64 PDF data as `pdfBase64` to `documents.create`. The PDF determines the page count. The default file name is document.pdf, status is draft and signOrder is false.
- Add the owner with `signers.add`, then pass the returned `signer.id` to `fields.add`. The self-signer starts pending.
- Field types are signature (default), initials, date, text and checkbox. All except checkbox default to required. Pages start at 0. Center coordinates x and y run from 0 to 1 from the top left and default to 0.5. Limit 200 fields.
- `signing.start` checks the layout, fingerprints the PDF and opens self-signing. The owner reviews, consents and signs in the app. Check progress with `signing.status`.
- To reuse a layout, call `templates.save` with the document ID and `templates.use` with the template ID.

Given a base64 string in `pdfBase64`, prepare a draft in one run.

```js
const { document: doc } = await app.exec('documents.create', { title: 'Acknowledgment', pdfBase64 });
const { signer } = await app.exec('signers.add', { id: doc.id });
await app.exec('fields.add', { id: doc.id, signerId: signer.id, page: 0, x: 0.4, y: 0.8 });
return app.exec('view.open', { view: 'edit', id: doc.id });
```

Read `help/database.md` before using `db_sql` with `database="signatures"`. Check relationships and revisions before writing.
