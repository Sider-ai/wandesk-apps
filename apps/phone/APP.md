# Phone

## Unified Command Registry

- L1 shortcuts are `await app.overview()` and `await app.saveToCloud()`, mapped to `project.overview` and `project.save`.
- L2 discovery with `app.commands()` returns `{ total, groups }`, with IDs grouped by name.
- Pass one group, comma-separated groups, `"all"` or `"*"` for `{ commands: [{ id, group, summary, args }] }`.
- A keyword matches IDs, groups, summaries and argument names. Matching ignores case.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.

## Constants & Direct-Build Reference (Zero-Probe)

- This is a retro phone simulator. Calls only generate screens. No telephone connection is made.
- Boot restores `lastScreen` from Wandesk KV or generates a main menu. Fallback options are Messages, Notes and Daily Fortune.
- Wait for `loading` to be false. `query.screen` returns plain `text` and the screen with HTML content and options. `query.options` lists choices as `{ text }` objects.
- `view.choose` takes a zero-based `index` (0 to 2 when all three choices are present). Generated labels are capped at 22 characters. Missing choices fall back to Back.
- `view.action` takes nonempty `text`. `view.home` requests the main menu.
- Pass a fictional contact or number as `target` to `call.dial` for a one-shot simulated call. Use `call.end` to request a hang-up.
- Each action sends up to 240 characters of current screen text and the action to Wandesk AI. Successful screens save automatically.

```js
const { screen } = await app.exec("call.dial", { target: "Alex" });
```
