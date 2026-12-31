# Changing the open project

`project.edit { cut, split, set, remove, order, add, settings, name }` works in that order as one undo step, saves, and returns the new timeline like `project.read`. An error changes nothing. Clip ids come from `project.read`.

- `set: [{ clip, ...fields }]`: any field from `project.build` for that kind of clip, plus `start` and `end` to move or resize what is not on the main track. A clip on the main track moves with `order`; shortening it closes the gap.
- `remove: [ids]`: the gap closes too. Titles, overlays and short sounds lying over a shot move with it; music under several shots stays, and when it ended with the picture it is shortened with it.
- `add: { clips, overlays, audio, texts, captions, effects, markers, transition, at }`: `at` is the position among the main clips (0 = first, default last). `transition` is for the added clips.
- `settings: { ratio, width, height, fps, background }`, `name`.
- Captions are text clips on their own track, listed as `caption`; change the wording with `text`.

## Cut a passage out of everything
Times are on the current timeline. Picture, sound, titles and music all lose that stretch.

```js
return await app.exec("project.edit", { cut: [[1, 1.5], [3, 4]] });
```

## Change one part of a shot
Split first, then use the new ids.

```js
const now = await app.exec("project.edit", { split: [1] });
const main = now.tracks.find((t) => t.track === "main").clips;
return await app.exec("project.edit", { set: [{ clip: main[1].id, speed: 0.5, filter: "mono" }] });
```

## New order, another format
```js
const main = (await app.exec("project.read")).tracks.find((t) => t.track === "main").clips;
return await app.exec("project.edit", {
  order: main.map((c) => c.id).reverse(),       // every main clip once
  settings: { ratio: "1:1", background: "blur" }, name: "Square version",
});
```
This changes the open project. To keep the first version, export it as `.video-studio.zip`, open that file (it becomes a new project) and edit the copy.

## Only trim or convert one file
```js
await app.exec("project.build", { name: "Beach short", clips: [{ file: "/Videos/beach.mp4", from: 2, to: 4 }] });
return await app.exec("project.export", { path: "/Videos/beach short.mp4" });
```

## Stills, captions, sound and an editable copy
```js
const still = await app.exec("project.export", { path: "/Pictures/cover.jpg", at: 1.5 });
const sound = await app.exec("project.export", { path: "/Music/beach.wav" });
const copy = await app.exec("project.export", { path: "/Videos/beach.video-studio.zip" });
return { still, sound, copy };
```

## Formats and this computer
mp4 and mov carry AAC sound where the computer has an AAC encoder (macOS and Windows do). Without one the result says `audioCodec: "opus"` with a note; tell the user that Apple players may then be silent. `.mov` and `.m4a` fail without that encoder, and `.flac` where there is no FLAC encoder; the error says so. `.mp4`, `.webm` and `.wav` are the safe choices.
