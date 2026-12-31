# Export and generate

`audio.export { path, file, from, to, sampleRate, channels, bitDepth, bitrate, loudness, parts, overwrite }`. Without `file` it writes the open tab; a session is mixed down. It returns `{ path, format, bytes, duration, sampleRate, channels, lufs, truePeakDb }`.

- `bitDepth`: 16, 24 (default) or 32 for wav; `bitrate` in kbps for mp3, m4a, ogg and opus. Markers are kept in wav.
- `.m4a` and `.ogg` depend on the encoders of the computer; when one is missing the error says so, and `.mp3`, `.wav` and `.flac` always work.

## Split a file
```js
return await app.exec("audio.export", {
  file: "/Music/song.mp3", bitrate: 160,
  parts: [{ path: "/Music/part 1.mp3", from: 0, to: 10 }, { path: "/Music/part 2.mp3", from: 10, to: 20 }],
});
```
To split at pauses, take the times from `sound` in `audio.analyze`.

## Tones, chords, sweeps, noise
```js
return await app.exec("audio.generate", {
  parts: [
    { tone: 1000, duration: 0.5, db: -18 },                      // Hz or a note such as "A4", "C#5"
    { silence: 0.25 },
    { tone: ["C4", "E4", "G4"], duration: 1, fade: 0.2 },        // together
    { tone: 200, to: 2000, duration: 1, waveform: "triangle" },  // sweep; sine triangle square sawtooth
    { noise: "pink", duration: 0.5, db: -20 },                   // white pink brown
  ],
  steps: [{ op: "effect", effect: "reverb", preset: "Tight Space" }],
  export: { path: "/Music/tones.flac", bitDepth: 24 },
});
```
`db` is the peak (default -12), `repeat` plays the whole list again, `channels: 1` makes it mono.
