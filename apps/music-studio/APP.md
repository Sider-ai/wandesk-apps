# Music Studio (`music-studio`)

Browser multitrack MIDI & synthesizer DAW with piano roll, pattern sequencing, and live playback. Control via `desktop_app_run(app_id="music-studio", code)`.

## Exposed `app` API
- `app.overview()`: Project title, BPM, and track count.
- `app.app`: Main Music Studio controller instance (`project` and `transport`).
