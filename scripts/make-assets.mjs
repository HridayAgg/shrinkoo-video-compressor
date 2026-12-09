import { mkdirSync, writeFileSync } from 'node:fs';
import { launchBrowser } from './browser.mjs';

const mark = `
<svg viewBox="0 0 32 32" width="100%" height="100%" aria-hidden="true">
  <rect x="1" y="1" width="30" height="30" rx="8" fill="#c8481f" />
  <rect x="7.5" y="7.5" width="17" height="17" rx="4.5" fill="none" stroke="#f3eee4" stroke-width="2.4" />
  <rect x="13" y="13" width="6" height="6" rx="1.5" fill="#f3eee4" />
</svg>`;

function page(markSize, title, subtitle, width, height) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    html, body { margin: 0; width: ${width}px; height: ${height}px; }
    body {
      background: #f3eee4;
      background-image: radial-gradient(rgba(28,26,22,.05) 1px, transparent 1px);
      background-size: 6px 6px;
      color: #1c1a16;
      font-family: Georgia, 'Times New Roman', serif;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${Math.round(width * 0.06)}px;
    }
    .top { display: flex; align-items: center; gap: ${Math.round(width * 0.018)}px; }
    .mark { width: ${markSize}px; height: ${markSize}px; flex: none; }
    .word { font-size: ${Math.round(width * 0.052)}px; font-weight: 700; letter-spacing: -0.04em; }
    h1 { font-size: ${Math.round(width * 0.085)}px; line-height: .98; letter-spacing: -0.045em; margin: 0; font-weight: 600; max-width: 92%; }
    h1 em { color: #c8481f; font-style: italic; }
    p { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; font-size: ${Math.round(width * 0.026)}px; color: #3b372f; margin: ${Math.round(width * 0.02)}px 0 0; }
    .bottom { display: flex; justify-content: space-between; align-items: end; font-family: system-ui, sans-serif; font-size: ${Math.round(width * 0.02)}px; color: #675f54; border-top: 1px solid #d8cebe; padding-top: ${Math.round(width * 0.018)}px; }
  </style></head><body>
    <div class="top"><div class="mark">${mark}</div><div class="word">Shrinkoo</div></div>
    <div><h1>${title}</h1><p>${subtitle}</p></div>
    <div class="bottom"><span>Browser-only video compression</span><span>No upload · No watermark</span></div>
  </body></html>`;
}

mkdirSync('public', { recursive: true });
const browser = await launchBrowser();
const tab = await browser.newPage();

const shots = [
  {
    file: 'public/og-image.png',
    html: page(
      120,
      'Make big videos small. <em>Without uploading them anywhere.</em>',
      'Target WhatsApp, email or Discord limits. FFmpeg runs in your browser.',
      1200,
      630,
    ),
    width: 1200,
    height: 630,
  },
  {
    file: 'public/apple-touch-icon.png',
    html: `<!doctype html><html><body style="margin:0;width:180px;height:180px;background:#c8481f;display:grid;place-items:center">
      <svg viewBox="0 0 32 32" width="118" height="118" aria-hidden="true">
        <rect x="1" y="1" width="30" height="30" rx="8" fill="#c8481f"/>
        <rect x="7.5" y="7.5" width="17" height="17" rx="4.5" fill="none" stroke="#f3eee4" stroke-width="2.4"/>
        <rect x="13" y="13" width="6" height="6" rx="1.5" fill="#f3eee4"/>
      </svg></body></html>`,
    width: 180,
    height: 180,
  },
];

for (const shot of shots) {
  await tab.setViewportSize({ width: shot.width, height: shot.height });
  await tab.setContent(shot.html);
  await tab.screenshot({ path: shot.file });
  console.log(`wrote ${shot.file}`);
}

await browser.close();

// A tiny web manifest and robots/sitemap live here too because they are
// generated from the same public assets.
writeFileSync(
  'public/site.webmanifest',
  JSON.stringify(
    {
      name: 'Shrinkoo Video Compressor',
      short_name: 'Shrinkoo',
      description: 'Compress video privately in your browser.',
      start_url: './',
      display: 'standalone',
      background_color: '#f3eee4',
      theme_color: '#f3eee4',
      icons: [
        { src: './apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
        { src: './favicon.svg', sizes: 'any', type: 'image/svg+xml' },
      ],
    },
    null,
    2,
  ),
);
console.log('wrote public/site.webmanifest');
