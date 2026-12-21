# claude-opus5.6

## Seconds in now

A 15-second animated film about time. Watch it: [`out/seconds-in.mp4`](out/seconds-in.mp4) (1080p, 60 fps, with sound).

One number runs through the film, always counted in seconds and always stretched to fill the frame:

| Time | Number | Scene |
|---|---|---|
| 0.0 s | 1 | A second. The numeral is the hand of a clock. |
| 2.0 s | 0.01 | A splash. The flat orange page turns out to be a pool seen from above. |
| 4.5 s | 86400 | A day. White architecture that only the moving sun makes legible, then the windows come on. |
| 7.0 s | 31 556 952 | A year. Traffic trails become growth rings, one paper terrace per month. |
| 9.5 s | 7 258 098 960 000 000 | A turn of the galaxy. Rings thin to star trails, trails shrink to stars, orbits lean into spiral arms. |
| 12.0 s | rewind | Every scene again, backwards. |
| 13.0 s | 0 | Now. The 0 is the o in "now"; squeezed shut it is the 1 again, so the film loops without a seam. |

### How it is made

Everything is plain JavaScript and GLSL. No animation library, footage, samples or 3D models.

- `src/film.js` is the edit. `render(t)` is a pure function of time, with true sub-frame motion blur.
- `src/type.js` is the typeface: constant-weight strokes on parametric skeletons, so any number fits any width.
- `src/scenes/` holds one file per scene: a ray-marched splash, a ray-marched city, the paper rings, the galaxy, the ending.
- `src/sdf.js` turns anything drawn on a canvas into a distance field. The city, the light trails and the rings all grow from it.
- `tools/score.mjs` synthesises the soundtrack at 120 bpm, so every cut lands on a beat. The rewind plays the film's own mix backwards.

### Run it

Open the player, which can also run the film live on your graphics card:

    npm run dev

Render it again (Node, ffmpeg and Playwright with Chromium needed; about an hour or two on 4 CPU cores without a GPU):

    npm run score && npm run frames && npm run encode

The figures: 86 400 s is one day; 31 556 952 s is the mean Gregorian year; the galactic figure is about 230 million of those years, the Sun's approximate orbital period; 0.01 s is the order of magnitude in which a milk-drop crown forms.

Captions are set in Host Grotesk (SIL Open Font License, see `assets/`).
