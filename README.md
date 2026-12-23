# 关键帧之间 / Between Keyframes

15 秒动态图形短片。128 BPM × 8 小节 = 15.000 秒，900 帧，一镜到底。

概念：动画从两个关键帧开始，动态设计师做的是它们之间的一切。

![《关键帧之间》全片动图预览，无声](film/preview.webp)

上面是无声预览。有声成片请下载：[1080p](film/between-1080p60.mp4?raw=true)（28 MB）、[1440p 母版](film/between-1440p60.mp4?raw=true)（56 MB）、[720p 小体积版](film/preview-720p60.mp4?raw=true)（9 MB）。第 6 小节有快速变化的高对比图案，对闪光敏感的观众请留意。

| 小节 | 时间 | 内容 |
|---|---|---|
| 1 | 0.00 s | 一个 ◆ 分裂成两个，时间轴像琴弦一样被拨响，弹出「之间」 |
| 2 | 1.88 s | 线被拉成缓动曲线；镜头一转，曲线原来是一条立体的路，中间帧逐个弹出 |
| 3 | 3.75 s | 四次落地，每次冲击波都给像素柱场换一种颜色 |
| 4 | 5.63 s | 「轻」是充气气球，「重」把它砸扁 |
| 5 | 7.50 s | 「光」穿过液态玻璃，逐光线计算色散，球、环、方、◆ 依次变形 |
| 6 | 9.38 s | 「快」：◆ 套 ◆ 的无限缩放，八种图形语言，每拍重新对齐 |
| 7 | 11.25 s | 拉远：刚才的画面只是 30 × 30 帧墙中的一帧；900 帧随后飞入时间轴，成为本片的色彩条形码 |
| 8 | 13.13 s | 两个关键帧合而为一：「关键帧之间，都是我。」 |

## 文件

- `film/between-1440p60.mp4`：母版；`film/between-1080p60.mp4`：网页版
- `film/preview-720p60.mp4`：小体积版；`film/preview.webp`：本页顶部的无声动图
- `film/index.html`：播放页，进度条即影片条形码
- `src/film.cpp`：全部编排，时间以拍为单位
- `src/film.ispc`：路径追踪器和二维图案着色器
- `src/core.*`：缓动、弹簧、降噪、调色
- `src/score.py`：配乐与音效合成；`src/gen_assets.py`：字形距离场与气球充气（泊松方程）

## 重新渲染

需要 ispc、g++、ffmpeg、支持 AVX-512 的 CPU、Open Image Denoise 2.x，以及 Python 的 numpy、scipy、pillow。

```bash
OIDN_LIB=/path/to/libOpenImageDenoise.so.2 ./render.sh frames film/between
```

字体：Noto Sans SC、Instrument Sans，均为 SIL OFL 1.1 授权，许可证全文见 `assets/*-OFL.txt`。

---

# Seconds in now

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

## How it is made

Everything is plain JavaScript and GLSL. No animation library, footage, samples or 3D models.

- `src/film.js` is the edit. `render(t)` is a pure function of time, with true sub-frame motion blur.
- `src/type.js` is the typeface: constant-weight strokes on parametric skeletons, so any number fits any width.
- `src/scenes/` holds one file per scene: a ray-marched splash, a ray-marched city, the paper rings, the galaxy, the ending.
- `src/sdf.js` turns anything drawn on a canvas into a distance field. The city, the light trails and the rings all grow from it.
- `tools/score.mjs` synthesises the soundtrack at 120 bpm, so every cut lands on a beat. The rewind plays the film's own mix backwards.

## Run it

Open the player, which can also run the film live on your graphics card:

    npm run dev

Render it again (Node, ffmpeg and Playwright with Chromium needed; about an hour or two on 4 CPU cores without a GPU):

    npm run score && npm run frames && npm run encode

The figures: 86 400 s is one day; 31 556 952 s is the mean Gregorian year; the galactic figure is about 230 million of those years, the Sun's approximate orbital period; 0.01 s is the order of magnitude in which a milk-drop crown forms.

Captions are set in Host Grotesk (SIL Open Font License, see `assets/`).
