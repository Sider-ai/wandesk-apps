# Audio Studio (`audio-studio`)

Use `app_run` with app ID `audio-studio` for waveform processing and multitrack editing.

## Unified Command Registry

- L1 shortcuts are `await app.overview()`, `await app.saveToCloud()`, `await app.undo()` and `await app.redo()`.
- L2 discovery via `app.commands()` returns `{ total, groups: { fx: [ids], ... } }`. The index follows live command registration.
- Pass a group, comma-separated groups such as `"edit,fx"`, `"all"` or `"*"` for `{ commands: [{ id, group, summary, args }] }`. Keywords match IDs, groups, summaries and argument names.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs suggest nearby IDs. Disabled commands reject in the current document context.
- Native IDs work directly. Compatibility commands include `get_state`, `list_commands` with `{ query }` (up to 60 matches) and `run_command` with `{ id, params }`. The legacy dispatcher, `app.app` and native methods such as `app.commands.get(id)` remain available.

## Constants & Direct-Build Reference (Zero-Probe)

- Document kinds are `audio` (waveform) and `session` (multitrack). Track types are `audio`, `bus` and `master`.
- New waveform defaults are 48000 Hz, stereo (2 channels) and 32-bit float. Preferences can change rate and channels. Bit depth choices are 8, 16, 24 and 32. Sessions default to 48000 Hz and 32 bits.
- Duration is in seconds. Selection and clip positions use sample frames from zero. Multiply seconds by the document sample rate and round. At 48000 Hz, one second spans 48000 frames per channel.
- The time display defaults to decimal. The custom frame-rate preference starts at 12 fps and only affects time formatting.
- `fx.fadeIn` and `fx.fadeOut` accept `{ curve: 0 }` by default. `fx.normalizePeak` takes `peak` in dB (default -0.1). Registered effect dialogs such as `fx.normalize` accept `{ values }` for direct processing or `{ repeat: true }` to reuse settings.
- With a non-silent waveform open, select the whole file and normalize it to -1 dB in a single app run.

```js
await app.exec("edit.selectAll");
await app.exec("fx.normalizePeak", { peak: -1 });
return await app.overview();
```
