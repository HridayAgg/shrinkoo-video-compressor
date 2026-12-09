import { existsSync, readFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const requiredMarkup = [
  'id="compressor-form"',
  'id="dropzone"',
  'id="file-input"',
  'id="target-slider"',
  'id="target-number"',
  'name="quality"',
  'id="resolution"',
  'id="compress-button"',
  'id="cancel-button"',
  'id="sample-button"',
  'id="download-button"',
  'id="progress-panel"',
  'id="result-panel"',
  'id="error-panel"',
];
const requiredFiles = [
  'dist/privacy.html',
  'dist/404.html',
  'dist/robots.txt',
  'dist/sitemap.xml',
  'dist/favicon.svg',
  'dist/og-image.png',
  'dist/apple-touch-icon.png',
  'dist/site.webmanifest',
  'dist/sample.mp4',
];

const missing = requiredMarkup.filter((needle) => !html.includes(needle));
const missingFiles = requiredFiles.filter((file) => !existsSync(file));

if (missing.length || missingFiles.length) {
  for (const item of missing) console.error(`missing markup: ${item}`);
  for (const item of missingFiles) console.error(`missing file: ${item}`);
  process.exit(1);
}

console.log(
  `static smoke: compressor controls present in dist/index.html, ${requiredFiles.length} static assets present`,
);
