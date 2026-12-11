# Circuits (`circuits`)

Interactive schematic capture and PCB design application. Control via `desktop_app_run(app_id="circuits", code)`.

## Exposed `app` API
- `app.overview()`: Circuit title, component count, and wire count.
- `app.app`: Main Circuits controller instance (schematic editor and electrical rules checker).
