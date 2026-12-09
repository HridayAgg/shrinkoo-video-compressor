import { execFileSync } from 'node:child_process';
import { existsSync, statSync, writeFileSync } from 'node:fs';
import ffmpegPath from 'ffmpeg-static';
import { preview } from 'vite';
import { launchBrowser } from './browser.mjs';

const port = 4176;
const input = process.env.INPUT ?? 'public/sample.mp4';
const output = '/tmp/shrinkoo-verify-output.mp4';

if (!existsSync(input)) {
  console.error(`Missing ${input}. Run \`npm run sample\` first.`);
  process.exit(1);
}

const server = await preview({
  preview: { port, host: '127.0.0.1', strictPort: true },
});
const browser = await launchBrowser();
let failed = false;

try {
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (message) => logs.push(`[${message.type()}] ${message.text()}`));
  page.on('pageerror', (error) => logs.push(`[pageerror] ${error.message}`));

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
  await page.locator('#file-input').setInputFiles(input);
  await page.locator('#file-panel').waitFor({ state: 'visible', timeout: 10_000 });

  await page.locator('#target-number').fill(process.env.TARGET ?? '1');
  await page.locator('#target-number').dispatchEvent('change');
  await page.locator('#compress-button').click();

  await page.waitForFunction(
    () => {
      const result = document.querySelector('#result-panel');
      const error = document.querySelector('#error-panel');
      return (result && !result.hidden) || (error && !error.hidden);
    },
    { timeout: 300_000 },
  );

  if (await page.locator('#error-panel').isVisible()) {
    const message = await page.locator('#error-message').textContent();
    const detail = await page.locator('#error-log').textContent();
    const panel = await page.locator('#error-panel').innerText();
    throw new Error(`Compressor error: ${message}\n${detail ?? ''}\n${panel}`);
  }

  const after = await page.locator('#result-after').textContent();
  const reduction = await page.locator('#result-reduction').textContent();
  const meta = await page.locator('#result-meta').textContent();

  let saved = false;
  try {
    const downloadPromise = page.waitForEvent('download', { timeout: 20_000 });
    await page.locator('#download-button').click();
    const download = await downloadPromise;
    await download.saveAs(output);
    saved = true;
  } catch {
    // Blob downloads can be blocked in headless mode; read the blob directly.
    const base64 = await page.evaluate(async () => {
      const href = document.querySelector('#download-button')?.href;
      if (!href) throw new Error('No download link');
      const buffer = await (await fetch(href)).arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      return btoa(binary);
    });
    writeFileSync(output, Buffer.from(base64, 'base64'));
    saved = true;
  }

  if (!saved) throw new Error('Could not obtain the compressed output');

  const inputSize = statSync(input).size;
  const outputSize = statSync(output).size;
  if (outputSize === 0) throw new Error('Output is empty');
  if (outputSize >= inputSize) {
    throw new Error(`Output (${outputSize}) is not smaller than input (${inputSize})`);
  }

  // Full decode: fails on a corrupt container or broken stream.
  execFileSync(ffmpegPath, ['-v', 'error', '-i', output, '-f', 'null', '-'], {
    stdio: 'pipe',
  });

  console.log(`input:      ${inputSize} bytes`);
  console.log(`output:     ${outputSize} bytes (${after}, ${reduction} saved)`);
  console.log(`output meta: ${meta}`);
  console.log(`ratio:      ${(outputSize / inputSize).toFixed(3)}`);
  console.log('transcode:  WASM encode in headless Chromium + native ffmpeg decode OK');
} catch (error) {
  failed = true;
  console.error('transcode verification failed:', error.message);
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

process.exit(failed ? 1 : 0);
