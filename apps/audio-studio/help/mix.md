# Multitrack mixes

`mix.build { name, sampleRate (48000), tracks, markers: [{ at, name }], loudness, save, export, overwrite }`

- Track: `name`, `db` (-96 to 15), `pan` (-100 left to 100 right), `mute`, `fx: [{ effect, preset, values }]` (played live; see the steps help for effects), `duck`, `clips`.
- Clip: `file`, `at` (default: right after the clip before it), `from`, `to` (part of the file), `duration`, `db`, `fadeIn`, `fadeOut`, `loop` (whole file only), `name`. Clips that overlap on one track crossfade; put sounds meant to play together on different tracks.
- `duck: true` lowers the track by 12 dB whenever there is sound on tracks that are not loops; or `{ under: "Voice" | ["Voice", "Guest"], by: -10, fade: 0.4 }`.
- `loudness` applies to the exported file, not to the session. `lufs` and `truePeakDb` in the result describe that sound.
- `save` keeps the editable session (`.asesx`) with copies of its sounds in a folder beside it (`episode_Media`); keep the two together. Without `save` the app keeps the session in its own folder.

## Change a mix
```js
await app.exec("audio.open", { path: "/Music/episode.asesx" }); // skip when it is the open tab
const mix = await app.exec("mix.read");                         // { duration, tracks: [{ name, db, clips: [{ id, name, at, end, ... }] }] }
const voice = mix.tracks.find((t) => t.name === "Voice").clips[0];
return await app.exec("mix.edit", {
  set: [{ clip: voice.id, at: 3, db: 2, fadeOut: 0.5 }],
  setTracks: [{ track: "Music", db: -12, duck: { under: "Voice", by: -14 } }],
  addTracks: [{ name: "Jingle", pan: 20, clips: [{ file: "/Music/intro.wav", at: 0, to: 2, db: -6 }] }],
  loudness: -16, save: "/Music/episode 2.asesx", export: "/Music/episode 2.mp3",
});
```
Also `remove: [clip ids]` and `removeTracks: [names]`. It is one undo step. After moving clips, set `duck` again so the level follows the new times (`duck: false` clears it). Saving into a session file that was there before needs `overwrite: true` and the user's wish to replace it.
