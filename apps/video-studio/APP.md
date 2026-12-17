# Video Studio (`video-studio`)

Use `app_run` with app ID `video-studio` for timeline editing, media generation and project management.

## Unified Command Registry

- L1 shortcuts are `await app.overview()` (projects on Home, timeline in the editor), `await app.saveToCloud()`, `await app.undo()` and `await app.redo()`.
- L2 discovery via `app.commands()` returns `{ total, groups: { timeline: [ids], ... } }`.
- Pass a group, comma-separated groups such as `"inspect,effects"`, `"all"` or `"*"` for `{ commands: [{ id, group, summary, args }] }`. Keywords match IDs, groups, summaries and argument names.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs raise an error with nearby IDs.
- The library, createProject and openProject remain available. The editor also exposes editor, ctx, store, runner and the legacy tool dispatcher.

## Constants & Direct-Build Reference (Zero-Probe)

- Start with `project.create` or use `project.list` and `project.open` with `{ id }`. Await opening before editing. The default `original` ratio starts at 1920 x 1080 and adapts to the first picture or video.
- Fixed ratios include `16:9` (1920 x 1080), `9:16` (1080 x 1920) and `1:1` (1080 x 1080). Frame rates are 24, 25, 30 (default), 50 and 60 fps.
- Command times are seconds from zero. Stored timeline times are integer microseconds. For `set_transform`, x and y are frame fractions from center, with edges at +/-0.5. Scale 1 is original size, rotation uses degrees and opacity ranges from 0 to 1.
- Track kinds are `video`, `audio`, `text`, `effect`, `filter` and `adjust`. Images share video tracks. Example `add_effect` IDs include `blur`, `vignette`, `black-white`, `invert` and `sharpen`.
- Use `list_media` IDs for `add_media_to_timeline` with `{ media, place }`. Placement options include `end` (default), `playhead`, `after_selected` and `overlay`. Use `get_clip` with `{ clip }` for a timeline clip.
- `add_text` defaults to three seconds at the playhead. Positions are `top`, `center` and `bottom`. Create a fixed-size project and title in one call to the app.

```js
await app.exec("project.create", { ratio: "16:9" });
await app.exec("add_text", { text: "Opening", position: "center", start: 0, duration: 3 });
return await app.overview();
```
