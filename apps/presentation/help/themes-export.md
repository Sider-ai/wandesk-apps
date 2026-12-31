# Themes, saving and export

Recolor a deck, save it where the user asked, start another deck, and produce PDF or image files.

## Theme

- Pick the theme before adding content: `slide.build` takes `theme`. `Object.keys(app.THEMES)` lists all of them.
- `format.theme { theme }` recolors slides, text and shapes that use the previous theme's colors. Tables, charts and colors you chose yourself stay; restyle them with `edit.chart { colors }` and `edit.set_table_cells { cells: [{ row, col, fill, color }] }`.
- On `midnight`, text defaults to light; give dark text only to light shapes.

```js
await app.exec("format.theme", { theme: "clay" });
const file = await app.saveToCloud("/Documents/Clay version");
return { file, state: app.overview().saved, check: (await app.exec("file.check")).problems };
```

## Save

- `app.saveToCloud("/Folder/Name.pptx")` saves to that path, creating folders and replacing a file of that name. The extension is added if missing.
- `app.saveToCloud("Name")` saves to the app's Presentations folder, numbering the name if taken.
- `app.saveToCloud()` saves where the deck already is.
- Paths are the user's files as seen on the desktop: `/Documents/...`, `/Pictures/...`.
- The result is `{ ok, path, name }`; `app.overview().saved` is then `true`. Saving under a new path keeps the file of the old path, except for the untitled file that autosave made.

## Another deck

```js
const before = app.overview().path;
const deck = await app.exec("file.new", { name: "Second deck", theme: "midnight" });
await app.exec("slide.build", { replace: true, slides: [{ layout: "section", kicker: "PART TWO", title: "A second deck", body: "The first one stays saved" }] });
return { before, name: deck.name, saved: await app.saveToCloud("/Documents/Second deck.pptx") };
```

The first deck is saved before the new one opens. To open an existing file, open that file with this app.

## PDF, pictures and other formats

There is no command for them; `saveToCloud` always writes PowerPoint. The user can choose File > Export in the app: PDF document, PNG pictures, video, handouts or outline.
