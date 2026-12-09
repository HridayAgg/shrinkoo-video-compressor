# Shrinkoo Video Compressor — v1 spec

## Goal
A browser-only video compressor: drop a video, choose a target size / quality /
resolution cap, transcode locally with FFmpeg WASM (single-thread core), download
the smaller file. No uploads, accounts, backend, ads or analytics.

## Slices (single writer for integration)
- A (writer): scaffold + pure logic (format, presets, bitrate estimate, ffmpeg args, probe parser) + unit tests.
- B (writer): ffmpeg WASM plumbing, compressor UI state machine, progress/cancel/result/download.
- C (writer): landing page, brand, responsive/a11y polish, privacy + 404 pages, SEO assets.
- D (writer): docs, CI, Pages deploy, smoke test, real transcode verification.
- Read-only audits run in parallel: name collision, design/accessibility review.

## Stages
isolate (repo + spec) -> build (A,B,C,D) -> prove (typecheck, lint, unit, build, smoke, real transcode) -> ship (commit, push, Pages, preview).

## Acceptance
- Controls present above the fold; every button works.
- Pure helpers unit-tested incl. edge cases.
- `npm run typecheck && npm run lint && npm test && npm run build` green.
- Real transcode verified in headless Chromium with the WASM core (or blocker stated).
- MIT, README, CI workflow, Pages workflow, robots/sitemap/favicon/OG/404/privacy.
- Public GitHub repo `shrinkoo-video-compressor` pushed and verified.
