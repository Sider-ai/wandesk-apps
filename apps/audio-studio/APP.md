# Audio Studio (`audio-studio`)

Edit, clean, join, measure, generate, mix and convert sound. Everything runs through `app_run`, where `app` is ready to use. Do not read the app's program files, open its dialogs or measure by hand: the commands below take file paths, write file paths and return loudness and lengths.

Units: times are **seconds** (or `"1:05.5"`), levels are **dB**, loudness is **LUFS** (podcast and speech -16, streaming music -14, broadcast -23), peaks dBTP.

## Look first
```js
return await app.exec("audio.analyze", { file: "/Music/interview.wav" });
```
Returns `{ duration, lufs, truePeakDb, rmsDb, sampleRate, channels, sound: [[from, to], ...], silence: [[from, to], ...], silenceBelowDb, rmsDbOverTime }`. `sound` tells where the talking or playing is; use it to choose cut points. Longer pauses only: `minSilence: 1`.

## Edit a file in one call
Steps run in order, each on the result of the one before (times shift after a cut).

```js
return await app.exec("audio.process", {
  file: "/Music/interview.wav",
  steps: [
    { op: "denoise" },                          // learns the noise from a pause by itself; amount: 0 to 100 (80)
    { op: "trimSilence", keep: 0.2 },           // silence at both ends
    { op: "tightenPauses", longest: 0.6 },      // pauses inside become at most 0.6 s
    { op: "loudness", target: -16, peak: -1 },  // after the other level changes
    { op: "fadeIn", duration: 0.05 },
    { op: "fadeOut", duration: 0.3 },
  ],
  export: "/Music/interview clean.mp3",         // the ending picks the format: .wav .mp3 .flac .aif .m4a .ogg .opus
});
```
It returns `{ tab, before, steps: [{ op, duration, ... }], after: { duration, lufs, truePeakDb, rmsDb }, exported: [{ path, format, bytes, duration, ... }] }` and shows the result in a tab. Compare `after` with the request. An error names the step (`steps[2] (cut): "to" is 90 s, but the audio is 60 s long here`) and writes nothing.

Steps: `trim {from, to}` keeps only that part, `cut {from, to}` or `{ranges: [[from, to], ...]}` removes, `insertSilence {at, duration}`, `trimSilence`, `tightenPauses`, `denoise`, `loudness`, `normalize {peak}`, `gain {db, from, to}`, `fadeIn`/`fadeOut {duration, shape}`, `speed {factor, keepPitch}`, `pitch {semitones}`, `effect {effect, preset, values, from, to}`, `mute {from, to}`, `reverse`, `mono`, `stereo`, `append {file, gap | crossfade}`, `mix {file, at, db, loop, fadeIn, fadeOut}`, `marker {at, name}`. Details, reverb, equalizer, hum: `app_help("audio-studio", "steps")`.

## Join files
```js
return await app.exec("audio.process", {
  files: ["/Music/intro.wav", { file: "/Music/song.mp3", from: 0, to: 6 }], crossfade: 1, // or gap: 0.5
  export: ["/Music/joined.wav", { path: "/Music/joined.mp3", bitrate: 192 }],
});
```

## Mix voice, music and effects
```js
return await app.exec("mix.build", {
  tracks: [
    { name: "Voice", clips: [{ file: "/Music/interview.wav", at: 2 }], fx: [{ effect: "singleBandCompressor" }] },
    { name: "Music", db: -8, duck: { under: "Voice", by: -10 }, clips: [{ file: "/Music/song.mp3", loop: true, fadeIn: 1, fadeOut: 2 }] },
  ],
  loudness: -16, save: "/Music/episode.asesx", export: "/Music/episode.mp3",
});
```
`at` is where the clip starts; `loop` without `duration` runs to the end of the other tracks; `duck` lowers the track while the other speaks. It returns lengths, `lufs`, `truePeakDb` and every track and clip with its id. The `.asesx` session stays editable. Changing a mix, all options: `app_help("audio-studio", "mix")`.

## Convert, or make tones
```js
const mp3 = await app.exec("audio.export", { file: "/Music/interview.wav", path: "/Music/interview small.mp3", bitrate: 96, channels: 1 });
const beep = await app.exec("audio.generate", { parts: [{ tone: "A5", duration: 0.2 }, { silence: 0.3 }], repeat: 3, export: "/Music/beep.wav" });
return { mp3, beep };
```
Without `file`, `audio.export` writes the open tab. Splitting a file, sample rates, chords, sweeps, noise: `app_help("audio-studio", "export")`.

## Rules for files
- The user's files are not changed. Commands work on a copy in a new tab; always give a new path.
- An existing file is an error unless `overwrite: true`; do that only if the user wants it replaced. A file you read from is refused even then. Only when the user asked to change the file itself: `audio.process { file, steps, replaceOriginal: true }` without `export`.
- The app saves an open tab into its file about a second after an edit. After you change an opened file with other commands (`fx.*`, `edit.*`), the tab becomes a copy, the result says so, and `audio.export` writes it.
- `app_run` stops waiting after 60 s. For long recordings or mixes pass `timeout_ms: 300000`.
- `app.undo()` and `app.redo()` work on the open tab. `app.commands("fx")` or `app.commands("<word>")` lists everything else the editor can do, with settings. Recording a microphone needs the user: tell them to press the record button.

## More topics: `app_help("audio-studio", topic)`
- [Steps of audio.process](help/steps.md) (`steps`) Every step with its options, effects, presets and their settings.
- [Multitrack mixes](help/mix.md) (`mix`) Tracks, clips, ducking, changing a saved mix.
- [Export and generate](help/export.md) (`export`) Formats, splitting a file, tones, chords, sweeps, noise.
