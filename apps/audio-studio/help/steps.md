# Steps of audio.process

`audio.process { file | files, steps, export, name, replaceOriginal }`; without a file it works on the open tab. `from` and `to` limit a step to that range where listed. Leave out `export` to listen first: the result stays in a tab, a later `audio.process { steps }` continues there, and `audio.export { path }` writes it.

| op | options (default) |
|---|---|
| trim, mute, reverse | from, to |
| cut | from, to, or ranges: [[from, to], ...] all in the times before this step |
| insertSilence | at, duration |
| trimSilence | keep (0.1 s left at each end), threshold (dB, found by itself) |
| tightenPauses | longest (0.5 s), threshold |
| denoise | amount (80), noise: [from, to] of a passage with only noise, from, to |
| loudness | target (-16 LUFS), peak (-1 dB, limited when needed) |
| normalize | peak (-1 dB) |
| gain | db, from, to |
| fadeIn, fadeOut | duration, shape: linear, smooth, log, exp |
| speed | factor (2 = twice as fast), keepPitch (true), voice: true for speech, from, to |
| pitch | semitones (-36 to 36), voice: true keeps the voice natural, from, to |
| effect | effect, preset, values, from, to |
| mono, stereo | |
| append | file, from, to, gap or crossfade |
| mix | file, at, db, from, to, fadeIn, fadeOut, loop (to the end) |
| marker | at, name, duration |

```js
return await app.exec("audio.process", {
  file: "/Music/song.mp3",
  steps: [
    { op: "trim", from: "0:05", to: "0:25" },
    { op: "cut", ranges: [[2, 3], [8, 10]] },
    { op: "speed", factor: 1.25 },
    { op: "pitch", semitones: -2 },
    { op: "gain", db: -6, from: 0, to: 4 },
    { op: "mix", file: "/Music/interview.wav", at: 1, from: 1, to: 4, db: 6 },
    { op: "normalize", peak: -1 },
    { op: "fadeOut", duration: 2, shape: "smooth" },
  ],
  export: { path: "/Music/song short.wav", bitDepth: 16, sampleRate: 44100 },
});
```

## Effects
`preset` starts from a named setting, `values` changes single settings.

```js
return await app.exec("audio.process", {
  file: "/Music/interview.wav",
  steps: [
    { op: "effect", effect: "dehummer" },                                   // finds 50 or 60 Hz hum itself
    { op: "effect", effect: "parametricEq", preset: "Clear Voice" },        // also Telephone Band, Rumble Guard, Bass Boost
    { op: "effect", effect: "deesser" },                                    // sharp s sounds
    { op: "effect", effect: "speechVolumeLeveler", values: { target: -18 } }, // even out quiet and loud speakers
    { op: "effect", effect: "reverb", preset: "Tight Space", values: { wet: 15 } },
  ],
  name: "Voice polish",
});
```
- Others: echo, delay, chorus, flanger, phaser, studioReverb, dereverb, autoClickRemover (clicks), declipper (distorted peaks), hissReduction, hardLimiter, singleBandCompressor, multibandCompressor, dynamics, vocalEnhancer, mastering, stereoExpander, distortion, scientificFilter (low, high and band pass).
- Settings, ranges and presets of one effect:

```js
return (await app.commands("fx.echo")).commands.find((c) => c.id === "fx.echo").args;
```
- On the open tab the same effects run as `app.exec("fx.echo", { preset: "Canyon Call" })`, on the selection or, without one, on everything.
