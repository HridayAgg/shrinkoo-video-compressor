# Shrinkoo Video Compressor

Private, browser-only video compression. Drop a video, pick a target size, and
download a smaller MP4 — the file never leaves your device.

**Live demo:** https://hridayagg.github.io/shrinkoo-video-compressor/

![Shrinkoo social preview](public/og-image.png)

## What it is

Shrinkoo is a static web app that runs FFmpeg in the browser through
WebAssembly. It exists for the very ordinary problem of a good video being a
few megabytes too large for WhatsApp, email, Discord, or a web form.

There are no accounts, no uploads, no backend, no database, no ads, no analytics,
and no watermark.

## Features

- Drag-and-drop or file picker; MP4, WebM, MOV, MKV, AVI, M4V and OGV input
  where the browser/FFmpeg build can decode them.
- Video preview plus filename, input size, duration and resolution metadata
  (codec and FPS are filled in when the engine probes the file).
- Target-size presets for WhatsApp (16 MB), email (25 MB), Discord (25 MB) and
  Discord Nitro (50 MB), plus a 1–500 MB custom slider/number field.
- Quality presets: Best balance, Smaller, Smallest.
- Resolution cap: Original, 1080p, 720p or 480p (capped on the shorter edge, so
  portrait video is handled sensibly).
- Output: MP4 with H.264 video and AAC audio.
- Real transcoding with `@ffmpeg/ffmpeg` and the **single-thread** `@ffmpeg/core`
  build, so static hosting does **not** need COOP/COEP cross-origin isolation.
- Live FFmpeg progress, cancel, an error panel with technical details, and a
  result panel with before/after sizes, percentage saved, output metadata and a
  working download button backed by the real output blob.
- Handles video with audio and silent video; audio is budgeted inside the target
  and dropped cleanly when there is none.
- Impossible targets are detected by the bitrate estimator: Shrinkoo says the
  target is out of reach and produces the smallest reasonable file instead.
- One-click sample clip so the compressor can be tried immediately.
- Keyboard-accessible controls, labelled fields, visible focus states, reduced
  motion support, responsive layout, axe-clean (0 violations at WCAG 2.1 AA +
  best-practice rules).
- Privacy page, 404 page, favicon/app icon, OpenGraph/Twitter metadata,
  `robots.txt` and `sitemap.xml`.

## Stack

**Vite + TypeScript with vanilla DOM rendering** keeps the initial bundle small
(~25 kB of app JS) and avoids framework overhead for a single-page tool; FFmpeg
and the fonts are the only heavy assets, and the FFmpeg core is lazy-loaded only
when compression starts.

## Quickstart

Requirements: Node 20+ (developed on Node 24), npm.

```bash
git clone https://github.com/HridayAgg/shrinkoo-video-compressor.git
cd shrinkoo-video-compressor
npm install
npm run dev
```

Open the printed local URL.

### Build and preview

```bash
npm run build
npm run preview   # serves dist on 0.0.0.0:4173
```

`npm run preview` binds all interfaces so the site can be reached over a LAN or
Tailscale; use `npx vite preview --host 127.0.0.1` for loopback only.

## How compression works

1. **Read metadata.** The `<video>` element supplies duration and dimensions.
   When compression starts, the FFmpeg engine probes the file (`ffprobe` with an
   `ffmpeg -i` log fallback) for codec, FPS and audio streams.
2. **Estimate a bitrate budget.** `estimateBitratePlan` turns the target file
   size and duration into a total bitrate, reserves ~3% for container overhead,
   caps audio at a sensible share of the budget, enforces a resolution- and
   quality-dependent minimum video bitrate, and never plans above the source
   bitrate. If the target cannot fit, it returns `reachable: false` with an
   explanation.
3. **Encode once, constrained.** H.264 uses a CRF ceiling (23/27/31 by quality)
   plus `-maxrate`/`-bufsize` from the budget, so easy scenes stay small and the
   file stays near the target. The shorter edge is capped when a resolution is
   selected. Audio is AAC at 64–128 kbps depending on the budget. `+faststart`
   makes the MP4 streamable.
4. **Return the blob.** The output is read from FFmpeg's virtual filesystem into
   a browser blob; the download link is an object URL of that real blob. Input
   and output files are deleted from the virtual filesystem afterwards.

The pure parts (size formatting, presets, bitrate estimation, FFmpeg argument
construction, probe parsing) live in `src/lib/` and are unit-tested without a
browser. FFmpeg plumbing is in `src/ffmpeg/`, and the UI state machine is in
`src/ui/`.

### Privacy model

Your video is read into the tab's memory, transcoded locally by WebAssembly, and
handed back as a download. There is no upload endpoint. The page and the FFmpeg
engine are static files served by GitHub Pages, so the host sees ordinary page
requests (IP/user agent) like any website, but it never sees your video. No
cookies, local storage, analytics or ads are used. See
[privacy.html](privacy.html) for the full note.

## Browser requirements

- A modern browser with WebAssembly: recent Chrome/Edge, Firefox or Safari.
- No SharedArrayBuffer and no cross-origin isolation required (single-thread
  core).
- Enough memory for your video. FFmpeg holds input and output in memory, so
  phones do better with short clips; very large files may fail on low-memory
  devices. Shrinkoo warns above 1 GB and reports an error instead of uploading
  anything.
- MP4 output. WebM export is deliberately not offered: the current
  single-thread WASM core crashes with VP9 (`memory access out of bounds`), and a
  broken control would be worse than no control. See the roadmap.

## Project structure

```
shrinkoo/
├── index.html                 landing page + compressor
├── privacy.html               privacy note
├── 404.html                   self-contained static-host 404
├── public/                    favicon, icons, OG image, manifest, robots, sitemap, sample.mp4
├── src/
│   ├── main.ts                entry point
│   ├── styles.css             design tokens + all styles
│   ├── lib/                   pure, browser-free logic
│   │   ├── bitrate.ts         target size -> video/audio bitrate plan
│   │   ├── ffmpeg-args.ts     probe/encode command construction
│   │   ├── file.ts           extension + supported file helpers
│   │   ├── format.ts         byte/time formatting
│   │   ├── presets.ts        size/quality/resolution presets
│   │   └── probe.ts          ffprobe JSON + ffmpeg log parsing
│   ├── ffmpeg/
│   │   ├── compressor.ts     lazy core loading, probe, encode, cancel
│   │   └── support.ts        WebAssembly capability check
│   └── ui/
│       └── compressor.ts     DOM state machine
├── tests/                    Vitest unit tests for src/lib
├── scripts/                  asset generation, smoke, axe audit, real transcode check
├── SPEC.md                   v1 spec and acceptance criteria
├── DESIGN.md                 visual system notes
└── .github/workflows/        CI + GitHub Pages deploy
```

## Testing and verification

```bash
npm run typecheck     # tsc --noEmit
npm run lint          # eslint .
npm test              # 54 Vitest unit tests
npm run build         # typecheck + vite production build
npm run smoke:static  # built HTML contains every compressor control + static assets
```

The following need a Chromium binary (Playwright's cached browser, or
`CHROME_PATH=/path/to/chrome`; install with `npx playwright install chromium`):

```bash
npm run smoke            # loads the built page, checks controls, loads the sample, applies a preset
npm run audit            # axe-core WCAG 2.1 AA audit at desktop + mobile widths, screenshots
npm run verify:transcode # real WASM encode in headless Chromium, then native ffmpeg decode of the output
```

`verify:transcode` compresses `public/sample.mp4` to a 1 MB target and verifies
the downloaded blob decodes cleanly with the native FFmpeg binary. Regenerate
the sample or brand images with `npm run sample` / `npm run assets`
(`ffmpeg-static` and Chromium are dev dependencies).

Measured on the development machine (headless Chromium, WASM encode, native
FFmpeg full decode):

| Input | Target | Output | Saved |
|---|---|---|---|
| `public/sample.mp4` (1,775,000 B, audio) | 1 MB | 986,306 B | 44% |
| `public/sample.mp4` (1,775,000 B, audio) | 16 MB | 986,306 B | 44% |
| silent variant (1,732,044 B) | 1 MB | 921,372 B | 47% |

The 16 MB run lands on the same file because the CRF ceiling, not the target
cap, decides the quality for this short clip. Exact numbers vary by input and
device.

CI runs install, typecheck, lint, unit tests, build and the static smoke check on
every push and pull request. See `.github/workflows/ci.yml`.

## Roadmap

- Batch compression and a queue.
- Trim / crop before compressing.
- Server-side or native-app mode for very large files.
- WebM export once the WASM core supports VP9 reliably.
- WebCodecs hardware acceleration where available.
- Installable PWA / fully offline use after the engine is cached.

## Contributing

Issues and pull requests are welcome. Please:

1. Open an issue for anything larger than a small fix.
2. Keep pure logic in `src/lib/` and add unit tests for it.
3. Run `npm run verify` before opening a PR (plus `npm run smoke` if you changed
   the UI).
4. Match the existing style: strict TypeScript, no `any` without a reason,
   accessible markup, and honest copy.

## Credits and licence

MIT licensed (see [LICENSE](LICENSE)). The FFmpeg WebAssembly core loaded at
runtime is GPL-2.0-or-later and is not covered by the MIT licence; FFmpeg itself
is LGPL/GPL depending on the build. Fonts (Fraunces and Instrument Sans) are
SIL OFL, bundled via Fontsource.
