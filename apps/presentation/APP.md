# Presentations (`presentation`)

Edit PPTX files, layouts, and themes. Use slide snapshots to check structure and screenshots to check for text overflow and overlapping objects.

Use `app` directly in asynchronous `app_run` code.

## Common operations

- `app.overview()` returns slideCount, slideIndex, theme, snapshot, name, path, and saved.
- `app.slides` is equivalent to `app.P.getSlides(app.pres)`. Array indices start at 0; tool slide numbers start at 1.
- `await app.tool("read_slide", {slide:1})` shows object IDs, positions, and text.
- `await app.tool("add_slide", {layout:"title",title:"Quarterly Review"})` inserts a slide after the current one.
- `await app.tool("set_text", {slide,id,text})` changes a text object.
- `await app.saveToCloud(nameOrPath)` explicitly saves the PPTX; check the returned path.

## Example

```js
const position = app.slides.length + 1;
const r = await app.tool("add_slide",{layout:"content",position,title:"Plan",body:"Confirm budget\nSchedule delivery"});
if (!r.ok) throw Error(r.content);
return await app.tool("read_slide",{slide:position});
```

## Guides

- [Slide order and layouts](help/slides-layout.md) (`slides-layout`) Choose title, content, column, or blank layouts; insert and move slides and check their order.
- [Shapes, text, and tables](help/shapes-text.md) (`shapes-text`) Position objects in inches, set font sizes and outlines in points, and edit text by ID.
- [Images and native charts](help/media-charts.md) (`media-charts`) Read image bytes and series data through the presentation engine and insert charts in an edit transaction.
- [Themes, saving, and export](help/themes-export.md) (`themes-export`) Choose a supported theme and distinguish cloud PPTX, PDF, and image output.
