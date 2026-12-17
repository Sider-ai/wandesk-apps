# Survey (`survey`)

Build questionnaires, preview drafts and export responses. Run JavaScript with `app_run(app_id="survey", code)`.

Before using `db_sql` with `database="survey"`, read [the database guide](help/database.md) and check relationships and revisions.

## Unified Command Registry

**L1 shortcuts** — `app.overview()`, `await app.saveToCloud()`, `await app.undo({ surveyId })` and `await app.redo({ surveyId })`. The controller and storage backend remain available as `app.ui` and `app.backend`.

**L2 discovery and execution**
- `app.commands()` returns `{ total, groups: { group: [ids] } }`.
- Pass a group, comma-separated groups such as `'survey,question'`, `'all'` or `'*'` for `{ commands: [{ id, group, summary, args }] }`.
- A keyword matches IDs, groups, summaries and argument names, ignoring case.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.

## Constants & Direct-Build Reference (Zero-Probe)

- `survey.create` saves a draft and returns `surveyId`, `pageId` and `questionIds`. Defaults are `Untitled survey`, an empty description, one blank page and no questions. Pass the returned ID explicitly when working from home.
- Question types are `single` (default), `multi`, `dropdown`, `rating`, `nps`, `matrix`, `slider`, `ranking`, `text`, `textarea`, `multitext`, `contact`, `datetime` and `statement`. Questions default to `required: false`. Supply choice labels as strings when creating questions.
- Page and question indexes start at zero. Additions append by default. Session edits autosave after a 700 ms delay. `project.save` flushes all sessions.
- `view.open` accepts `design` (default), `analyze` or `analyze/responses`. `export.csv` and `export.json` return response text.
- Create questions in one request and preview the draft from page zero.

```js
const { surveyId } = await app.exec('survey.create', {
  title: 'Workshop feedback',
  questions: [{ type: 'single', title: 'Would you return?', choices: ['Yes', 'No'], required: true }]
});
return await app.exec('view.preview', { surveyId });
```
