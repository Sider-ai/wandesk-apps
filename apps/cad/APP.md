# 2D CAD (`cad`)

Browser 2D CAD drafting application supporting layers, precision dimensions, geometric entities, and DXF/SVG export. Control via `desktop_app_run(app_id="cad", code)`.

## Exposed `app` API
- `app.overview()`: Active drawing name, layer count, and entity count.
- `app.app`: Main CAD controller instance (active document, command system, viewport).
