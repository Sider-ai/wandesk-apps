# Every option of project.build

`project.build { name, ratio | width + height, fps, background, clips, transition, overlays, audio, texts, captions, captionStyle, captionPosition, captionSize, effects, markers, replace }`. An unknown name is an error listing the known ones.

- `ratio`: 16:9 9:16 1:1 4:3 3:4 4:5 21:9 2:1. `fps`: 24 25 30 50 60. `background`: `"#rrggbb"` or `"blur"`.
- `replace: true` puts the result into the open project in place of its timeline (one undo step) instead of making a new project.

## clips and overlays
Both take: `file` (video or picture), `from`, `to` or `duration`, `speed` (0.1 to 100; sound keeps its pitch unless `keepPitch: false`), `volume`, `mute`, `fadeIn`, `fadeOut` (picture and sound), and the look below. `duration` is the length on the timeline after speed; pictures take only `duration` (default 3). `clips` also take `transition` (to the next clip; `null` for a hard cut); `overlays` take `start`.

- `fit: "cover" | "contain"`, or `width` (fraction of the frame width), or `scale`. `place`: center top bottom left right top-left top-right bottom-left bottom-right; or `x`, `y`. `rotation` in degrees, `opacity` 0 to 1, `flip: "horizontal" | "vertical" | "both"`.
- `crop: { l, t, r, b }`: fraction cut off each side.
- `filter: "warm"` or `{ id, intensity }`; `adjust: { brightness, contrast, saturation, exposure, temperature, tint, highlights, shadows, vibrance, sharpen, vignette, fade, grain }`, each -100 to 100.
- `chroma: "#00ff00"` or `{ color, strength, spill }` removes a green screen; put the clip in `overlays` over the new background.
- `blend`: multiply screen overlay darken lighten soft-light hard-light difference add ...
- `animate: { in, out, loop }`: an id or `{ id, duration }`.
- `keys: { x, y, scale, rotation, opacity, volume }`: movement as `[seconds from the clip's start, value, ease]` points. Eases: linear easeIn easeOut easeInOut smooth overshoot bounce hold.

```js
return await app.exec("project.build", {
  name: "Vertical cut", ratio: "9:16", background: "blur",
  clips: [
    { file: "/Videos/beach.mp4", from: 0, to: 2, transition: "slide-left" },
    { file: "/Videos/boat.mp4", from: 3, to: 5, fit: "cover", filter: "warm", adjust: { brightness: 10, contrast: 15 } },
  ],
  overlays: [{ file: "/Pictures/logo.png", start: 0, duration: 4, width: 0.25, keys: {
    x: [[0, -0.7], [0.6, -0.33, "easeOut"]], y: [[0, -0.42]], opacity: [[3.5, 1], [4, 0]] } }],
  captions: "/Videos/talk.srt", captionStyle: "boxed", captionPosition: "bottom",
  effects: [{ effect: "vignette" }, { filter: "cinema", intensity: 60, start: 2, end: 4 }],
  markers: [{ time: 2, name: "Second shot" }],
});
```

## audio
`file` (a video works too: only its sound), `start`, `end`, `from`, `to`, `duration`, `speed`, `volume`, `fadeIn`, `fadeOut`, `loop`, `duck`, `keys: { volume: [[seconds, percent], ...] }`. Items may overlap. `duck: { to: 20, fade: 0.4 }` lowers this item to 20 percent of its volume while any other audio item without `duck` plays. A clip's own sound does not trigger it; use `keys` for that.

## texts
`text` (line breaks allowed; long lines wrap), `start`, `end` or `duration` (default 3), `preset`, `position` (as `place`; or `x`, `y`), `fadeIn`, `fadeOut`, `animate`, `keys`, `style`. In `style`: `font` (Inter Poppins Montserrat Oswald "Bebas Neue" Anton "Playfair Display" Merriweather Lobster Pacifico "Dancing Script" "Permanent Marker" "Roboto Mono"; Chinese, Japanese and Korean always have a font), `size` (pixels of the finished frame), `color`, `bold`, `italic`, `align`, `letterSpacing`, `lineHeight`, `strokeColor`, `strokeWidth`, `bgColor`, `bgOpacity` (0 to 1), `bgRadius`, `shadowOpacity`, `boxWidth` (pixels).

- Presets: plain title-bold outline subtitle yellow-caption neon serif label marker script mono lower-third headline news quote note speech thinking price minimal heavy retro clean-caption boxed highlighter cinematic arcade playful ribbon handle chat.

## captions
A list of `{ start, end, text }`, or the path of an `.srt` or `.vtt` file. `captionStyle`: clean (default) boxed bar glow marker playful cinema type bold-rise pop-sweep word-pop heavy-sweep. `captionPosition`: bottom center top. `captionSize` in pixels.

## effects
Each item has one of `effect`, `filter`, `adjust`, with `start` and `end` (default: the whole video); effects take `params` (a wrong name lists the right ones), filters `intensity` 0 to 100.

## Ids
- Transitions: crossfade fade-black fade-white blur zoom-in zoom-out wipe-left wipe-right wipe-up wipe-down slide-left slide-right slide-up slide-down circle-open circle-close clock blinds pixelize glitch spin flash ripple luma-fade cover-left reveal-right diagonal-wipe zoom-punch light-sweep film-burn cube card-flip page-turn whip-pan focus-pull.
- Filters: vivid clear warm cool teal-orange soft fresh sunset food pastel moody vintage film-stock cinema faded cyber mono noir silver sepia honey autumn arctic mint.
- Effects: blur vignette black-white invert sharpen zoom-pulse shake vhs film-grain old-film scanlines posterize glow light-leak flash sparkle rgb-split glitch wave pixelate mirror kaleidoscope split-screen letterbox tilt-shift duotone bloom lens-flare bokeh confetti hearts snow rain fog.
- `animate.in`: fade-in zoom-in slide-left-in slide-right-in slide-up-in slide-down-in pop-in bounce-in blur-in rise-in drop-in; texts also typewriter word-pop word-rise letters-rise. `out`: fade-out zoom-out slide-left-out slide-right-out slide-up-out slide-down-out pop-out blur-out. `loop`: push-in pull-out pan-left pan-right pan-up pan-down pulse float sway spin wobble heartbeat.
- A wrong id is an error that lists every valid one.
