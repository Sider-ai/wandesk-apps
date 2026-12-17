# Reader (reader)

Create interactive fiction with Wandesk AI. Books, pages, and pending choices persist in Wandesk KV.

## Unified Command Registry

Use the open window through `app_run`.

- L1 shortcuts — `app.overview()` returns the view, book count, current book, busy state, error, and reading style.
- L2 discovery — `app.commands()` returns `{ total, groups }` with IDs by group.
  Pass one group, comma-separated groups, `all`, or `*` for `{ commands: [{ id, group, summary, args }] }`.
  Other keywords match IDs, groups, summaries, and argument names.
- L2 execution — `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with suggestions.
- Groups — `reader`, `book`, `reading`, `view`.

## Constants & Direct-Build Reference (Zero-Probe)

- Start on the shelf. `book.start` requires a premise and accepts an optional title. Titles are limited to 24 characters. The opening page has index 0.
- Use the returned numeric `bookId` to reopen or permanently delete a story. `book.list` returns saved books with numeric `id` fields.
- `reading.current` returns the book, pages, and choices. Advance an `ongoing` story with a choice or custom action. An empty choice list from a new turn marks the book `ended`. Use `reading.resume` to recover missing choices on an unfinished page.
- Starting or opening resets the theme to day and fontStep to 1. `view.style` accepts day or night and steps 0, 1, 2 for 15, 17, 19 pixels. `view.shelf` returns home.
- Start and follow the first choice in one run. Both generation steps use AI.

```js
const { page } = await app.exec('book.start', { premise: 'A lighthouse receives a signal from the future.' });
return page.choices.length ? await app.exec('reading.advance', { action: page.choices[0] }) : page;
```
