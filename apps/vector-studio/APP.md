# Vector Studio (`vector-studio`)

Professional browser vector graphics & SVG editor supporting layers, Bezier paths, gradients, typography, and SVG import/export. Control via `desktop_app_run(app_id="vector-studio", code)`.

## Exposed `app` API
- `app.overview()`: Returns open documents and active artboard dimensions/layers.
- `app.newDocument({ name?, width?, height? })`: Create a blank vector artboard.
- `app.importSvg(svgText, { name? })`: **Recommended.** Parse any standard `<svg viewBox="...">...</svg>` string into a native editable vector document and fit the viewport.
- `app.addSvgNodes(svgText)`: Append SVG vector nodes to the active layer.
- `app.exportSvg(opts?)`: Export the active document as an SVG string.
- `await app.saveToCloud(path?)`: Export and write `.svg` directly to cloud storage (no dialog).

## Golden Pattern
```js
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" width="800" height="400">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient></defs>
  <rect width="800" height="400" rx="24" fill="url(#bg)"/>
  <circle cx="140" cy="200" r="64" fill="#38bdf8" opacity="0.9"/>
  <text x="240" y="190" fill="#ffffff" font-family="sans-serif" font-size="48" font-weight="700">Wandesk Studio</text>
  <text x="240" y="242" fill="#93c5fd" font-family="sans-serif" font-size="22">Vector Design · Instant Output</text>
</svg>`;
const res = app.importSvg(svg, { name: 'Brand Banner' });
await app.saveToCloud('VectorStudio/brand-banner.svg');
return res;
```
