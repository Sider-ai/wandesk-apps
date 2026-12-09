# Video Studio (`video-studio`)

Native timeline video editor supporting multitrack clips, media library, captions, transitions, voiceover, and export. Control via `desktop_app_run(app_id="video-studio", code)`.

## Exposed `app` API
- `app.editor` / `app.ctx` / `app.store` / `app.library`: Editor and media library instances.
- `app.tool(name, args)`: Invoke native timeline and editing tools.

## Golden Pattern
```js
const project = await app.tool('get_project');
const media = await app.tool('list_media');
return { project, media };
```

## Tool Reference (`await app.tool(name, args)`)
- `get_project`: `{}` — Current timeline, tracks, and clip list.
- `list_media`: `{}` — List all audio/video/image assets in the media library.
- `get_clip`: `{ id: "..." }` — Inspect a specific timeline clip.
- `add_media_to_timeline`: `{ mediaId: "...", track?: 0, start?: 0 }`
- `generate_transition`: `{ ... }`
- `add_voiceover`: `{ ... }`
