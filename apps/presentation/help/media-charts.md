# Charts, tables and pictures

Every option of charts and tables, with examples that work as they are; pictures from files or drawn in code.

Each block runs on its own on a new last slide. Inside `slide.build`, write the same fields as `{ type: "chart", ... }` without `slide`.

## Charts

`insert.chart` takes `slide, x, y, w, h, kind, categories, series` and:

| option | value |
| --- | --- |
| `kind` | `column`, `bar` (horizontal), `line`, `area`, `pie`, `doughnut`, `radar`, `scatter`, `bubble` |
| `series` | `[{ name, values, color? }]`; one plain number or `null` per category, no text such as `"1,200"` |
| `colors` | one per series; one per slice for pie and doughnut. Default: theme palette |
| `labels` | `true` shows values, `"percent"` for pie and doughnut |
| `number_format` | Excel format for labels and axis: `"#,##0"`, `"0.0%"` (values as 0.125), `'"$"#,##0'`, `'#,##0" kg"'` |
| `legend` | `"bottom"`, `"top"`, `"right"`, `"left"`, `"none"` |
| `stacked` | `true` or `"percent"` for column, bar and area |
| `title`, `font_size` | text on top; points, default 12 |

```js
const slide = app.slides.length + 1;
await app.exec("slide.add", { layout: "canvas", position: slide, title: "Harvest by orchard" });
const bars = await app.exec("insert.chart", { slide, x: 0.8, y: 1.8, w: 6.6, h: 4.7,
  kind: "column", stacked: true, labels: true, number_format: "#,##0", title: "Tonnes",
  categories: ["North", "East", "South"],
  series: [{ name: "Apples", values: [420, 380, 510] }, { name: "Pears", values: [190, 260, 140] }] });
const ring = await app.exec("insert.chart", { slide, x: 7.8, y: 1.8, w: 4.7, h: 4.7,
  kind: "doughnut", labels: "percent", legend: "right",
  categories: ["Fresh", "Juice", "Export"], series: [{ name: "Use", values: [55, 25, 20] }] });
await app.exec("edit.select", { slide });
return { bars, ring };
```

Change a chart later; fields left out stay:

```js
const slide = app.slides.length + 1;
await app.exec("slide.add", { layout: "canvas", position: slide, title: "Forecast" });
const { ids: [id] } = await app.exec("insert.chart", { slide, x: 0.8, y: 1.8, w: 11.7, h: 4.7,
  kind: "column", categories: ["Q1", "Q2", "Q3", "Q4"], series: [{ name: "Plan", values: [10, 12, 15, 18] }] });
return await app.exec("edit.chart", { slide, id, labels: true, colors: ["#506581", "#F0883E"], legend: "top",
  series: [{ name: "Plan", values: [10, 12, 15, 18] }, { name: "Actual", values: [11, 13, 14, null], chartKind: "line" }] });
```

Further fields of the chart format may be added at the top level. The result's `ignored` names any that do not exist.

- Axes: `valueAxis: { min, max, majorUnit }`, `valueAxisTitle`, `categoryAxisTitle`, `valueAxisHidden`, `categoryAxisOrientation: "maxMin"` (first bar on top), `categoryAxisLabelRotationDeg`.
- Look: `gapWidthPct`, `overlapPct`, `holeSizePct`, `lineMarkers`, `valueAxisMajorGridlines`, `titleStyle` and `textStyle: { sizePt, bold, color }`.
- Series: `pointColors: ["#AD4930", null, ...]` (one highlighted column), `chartKind: "line"`, `secondaryAxis: true`, `smooth`, `lineDash: "dash"`, `trendline: { type: "linear" }`. Scatter uses `xValues` and bubble also `bubbleSizes`, one per value, besides `categories`.

## Tables

`insert.table` takes `slide, rows, x, y, w` and `h` (default 0.45 in per row), `size` (default 14), `col_widths` (relative), `aligns` (per column), `header_row: false`, `color`, `header_fill`, `header_color`, `band_fill`. Cells are text; format numbers yourself. Up to 60 rows and 20 columns; on a slide at most 10 rows read well.

```js
const slide = app.slides.length + 1;
await app.exec("slide.add", { layout: "canvas", position: slide, title: "Trail status" });
const { ids: [id] } = await app.exec("insert.table", { slide, x: 0.8, y: 1.9, w: 11.7, h: 2.8, size: 16,
  col_widths: [3, 1, 2], aligns: ["left", "right", "center"],
  rows: [["Trail", "Km", "Status"], ["Lakeside", "6.2", "Open"], ["Ridge", "11.8", "Closed"], ["Forest loop", "4.5", "Open"]] });
await app.exec("edit.set_table_cells", { slide, id,
  cells: [{ row: 3, col: 3, text: "Closed until May", color: "#A8503C", bold: true }, { row: 2, col: 3, fill: "#CFE3D4" }] });
await app.exec("edit.select", { slide });
return await app.exec("file.check", { slides: [slide] });
```

Rows and columns count from 1, header included. `add_rows: 2` appends rows, `remove_rows: [4]` deletes.

## Pictures

`insert.image` takes `slide, path, x, y, w, h`. The picture keeps its proportions inside the box; `fit: "fill"` stretches it. Any PNG, JPEG, GIF, WebP or SVG in the user's files works. Without a file, draw one:

```js
const canvas = Object.assign(document.createElement("canvas"), { width: 1200, height: 900 });
const g = canvas.getContext("2d");
g.fillStyle = "#DBE5FA"; g.fillRect(0, 0, 1200, 900);
g.fillStyle = "#245CE0"; g.beginPath(); g.moveTo(100, 800); g.lineTo(520, 260); g.lineTo(940, 800); g.fill();
g.fillStyle = "#F0883E"; g.beginPath(); g.arc(930, 240, 90, 0, 7); g.fill();
const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
await wandesk.fs.write("/Pictures/mountain.png", blob, { overwrite: true, createMissingParents: true });
const slide = app.slides.length + 1;
await app.exec("slide.add", { layout: "canvas", position: slide, title: "The route" });
const image = await app.exec("insert.image", { slide, path: "/Pictures/mountain.png", x: 0.8, y: 1.8, w: 6, h: 4.5 });
await app.exec("insert.text", { slide, x: 7.2, y: 1.9, w: 5.3, h: 1.2, size: 18, text: "Two days on foot, one night at the hut." });
await app.exec("edit.select", { slide });
return image;
```
