# Files and Markdown

## Open and save

```js
await app.openPath("/Documents/Bike share review.docx");
const { path, dirty, pages, words } = await app.exec("file.overview");
await app.saveToCloud(); // waits until everything is written
const copy = await app.saveToCloud("/Documents/Bike share copy.docx", { overwrite: true });
return { path, dirty, pages, words, copy: copy.path };
```

- Edits save by themselves within a few seconds; `saveToCloud()` waits for it and throws when saving fails.
- After saving a copy, the copy is the open document. `overwrite: false` refuses an existing file.
- `doc.build` saves pending edits of the open document, then writes and opens the new one.

## Markdown

`doc.build` gives more control. For existing Markdown:

```js
return await app.writeMarkdown("# Minutes\n\n- Budget approved\n- Next meeting in May\n\n| Item | Owner |\n|---|---|\n| Venue | Ana |", "/Documents/Minutes.docx");
```

It replaces the file at that path. Pictures such as `![Plan](/Pictures/plan.png)` are embedded; `failedImages` lists those that could not be read. `await app.readFile("/Documents/notes.md")` returns `{ path, text }` of a text file.

## Undo

`await app.undo()` takes back the last command, `await app.undo(3)` three, `await app.redo()` repeats. A file replaced by `doc.build` stays in File > Version history.
