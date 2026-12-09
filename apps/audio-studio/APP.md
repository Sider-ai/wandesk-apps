# Audio Studio (`audio-studio`)

Native browser multitrack digital audio workstation (DAW) with waveform editing, effects chains, diagnostics, and batch processing. Control via `desktop_app_run(app_id="audio-studio", code)`.

## Exposed `app` API
- `app.app` / `app.commands`: Audio Studio core and command registry.
- `app.tool(name, args)`: Invoke state query, command search, and command execution (`app.tools`).

## Golden Pattern
```js
const state = await app.tool('get_state');
const fx = await app.tool('list_commands', { query: 'fx.' });
return { state, fx };
```

## Tool Reference (`await app.tool(name, args)`)
- `get_state`: `{}` — Current audio project metadata (name, duration, sample rate).
- `list_commands`: `{ query?: "fx." }` — Search commands and effects (`fx.`, `edit.`, `file.`).
- `run_command`: `{ id: "command.id", params?: { ... } }` — Execute an audio command or effect.
