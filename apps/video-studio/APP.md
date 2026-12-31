# Video Studio (`video-studio`)

Cut, join, title, caption, mix and export videos. Everything runs through `app_run`, where `app` is ready to use. Do not read the app's program files, drive its dialogs or convert files by hand: the commands below take file paths and write file paths. Source files are never changed.

Units: times are **seconds**; volume is **percent** (100 = unchanged); `x`/`y` are fractions of the frame from its center (edges at -0.5 and 0.5, down is positive); scale 1 = the whole picture just fits in the frame.

## Make a video in one call
Decide the cut first, then send all of it to `project.build`. `media.import` is not needed; paths are enough.

```js
return await app.exec("project.build", {
  name: "Weekend trip", ratio: "16:9", fps: 30,              // or width + height; without either the first picture decides
  clips: [                                                   // the main track: they play one after another
    { file: "/Videos/beach.mp4", from: 1, to: 5, fadeIn: 0.5 },  // from/to = the part of the file to use
    { file: "/Videos/boat.mp4", from: 2, to: 8, speed: 2, volume: 60 },
    { file: "/Pictures/view.jpg", duration: 3, fit: "cover", animate: { loop: "push-in" }, fadeOut: 1 },
  ],
  transition: { type: "crossfade", duration: 0.5 },          // at every cut; one clip can have its own "transition"
  overlays: [{ file: "/Videos/phone.mp4", start: 4.5, duration: 2, width: 0.18, place: "bottom-right", mute: true }], // picture-in-picture
  audio: [
    { file: "/Music/song.mp3", volume: 40, fadeIn: 1, fadeOut: 2, duck: true }, // duck: quieter while other audio items play
    { file: "/Music/voice.wav", start: 1, from: 1, to: 5 },
  ],
  texts: [{ text: "Weekend trip", start: 0.5, end: 3, preset: "title-bold", position: "center", animate: { in: "fade-in", out: "fade-out" } }],
  captions: [{ start: 3.2, end: 5, text: "We left at sunrise" }, { start: 7.2, end: 9, text: "and stayed all day" }], // or "/Videos/talk.srt"
});
```
It saves and opens a new project and returns `{ projectId, size, fps, duration, tracks: [{ track, clips: [{ id, file, start, end, from, to, speed, volume, ... }] }], warnings }`. Check `duration`, the clip times and `warnings` against the request. A mistake throws, naming the field (`clips[1]: boat.mp4 is 10 s long, but this needs it up to 30 s`), and nothing is built.

- Length = sum of the main clips. A transition sits across the cut and does not shorten the video.
- Vertical from wide footage: `ratio: "9:16"` with `fit: "cover"` on the clips (fills, cuts the sides) or `background: "blur"` (whole picture over a blurred copy).
- Remove a clip's own sound: `mute: true`. Music stops with the picture; `loop: true` repeats a short one.
- All options, keyframes, green screen, captions and the lists of transitions, effects and presets: `app_help("video-studio", "build")`.

## Look at it before exporting
```js
return await app.exec("project.check", { times: [0.5, 2, 4, 6, 8.5] });
```
It puts those stills on screen: call `app_screenshot` next and look at them. It returns the brightness of each still (`black: true` when empty) and `sound: { peakDb, clipping, rmsDb: [one value per second] }`. The next project command closes the stills.

## Write the file
The ending of `path` chooses the format: `.mp4 .mov .webm .gif`, sound only `.wav .m4a .ogg .flac`, `.png .jpg` (one still), `.srt`, `.video-studio.zip` (editable copy).

```js
return await app.exec("project.export", { path: "/Videos/trip.mp4", resolution: 720 }); // resolution = short side in pixels
```
`{ done: true, path, bytes, duration, size, fps, videoCodec, audioCodec }` means the file is there. `{ done: false, percent, secondsLeft }` means it is still being written; keep the app open and repeat until done:

```js
return await app.exec("project.exportStatus"); // waits up to 40 s; { cancel: true } stops it
```
- Options: `fps`, `quality: "small" | "balanced" | "high"`, `mbps`, `from`/`to` (only that part), `at` (time of a still), `width` (GIF).
- An existing file is an error unless you pass `overwrite: true`; do that only if the user wants it replaced. The project's own source files are always refused.
- No `.mp3` here: export `.wav`, then `audio.export` in Audio Studio.

## Change a project
```js
const { projects } = await app.exec("project.list");               // [{ id, name }], newest first
await app.exec("project.open", { name: "Weekend trip" });          // or { id }, or { file: "/Videos/x.video-studio.zip" }
const now = await app.exec("project.read");                        // same shape as project.build returns
const clips = now.tracks.find((t) => t.track === "main").clips;
const title = now.tracks.flatMap((t) => t.clips).find((c) => c.text === "Weekend trip");
return await app.exec("project.edit", {                            // one undo step, saved at once
  set: [{ clip: clips[0].id, to: 4, volume: 50 }, { clip: title.id, text: "Our trip", end: 2.5 }],
  remove: [clips[2].id],
  add: { clips: [{ file: "/Videos/phone.mp4", from: 0, to: 3 }], texts: [{ text: "The end", start: 7, end: 9 }] },
});
```
Send only what changes. Cutting out a passage, splitting, reordering, changing the format: `app_help("video-studio", "edit")`.

## Good to know
- `app_run` stops waiting after 60 s. A build with long files can need `timeout_ms: 300000`. An export that was started goes on after a timeout: ask `project.exportStatus`, do not start it again.
- "The timeline" commands need an open project: `project.open` or `project.build` first. `app.undo()` and `app.redo()` work there.
- Everything else in the editor: `app.commands("timeline")` or `app.commands("<word>")` lists commands with their arguments. AI generation and transcription use the user's AI credits; do not start them unasked. Recording screen or camera needs the user.

## More topics: `app_help("video-studio", topic)`
- [Every option of project.build](help/build.md) (`build`) Clips, picture-in-picture, movement, green screen, sound, texts, captions, effects, all ids.
- [Changing the open project](help/edit.md) (`edit`) Cutting passages, splitting, order, format, trimming one file, stills, sound formats.
