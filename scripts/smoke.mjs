import { preview } from 'vite';
import { launchBrowser } from './browser.mjs';

const port = 4175;
const server = await preview({
  preview: { port, host: '127.0.0.1', strictPort: true },
});
const browser = await launchBrowser();

let failed = false;
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });

  const required = [
    '#compressor-form',
    '#dropzone',
    '#file-input',
    '#target-slider',
    '#target-number',
    'input[name="quality"]',
    '#resolution',
    '#compress-button',
    '#download-button',
  ];
  for (const selector of required) {
    await page.locator(selector).first().waitFor({ state: 'attached', timeout: 5_000 });
  }

  const title = await page.title();
  if (!title.includes('Shrinkoo')) throw new Error(`Unexpected title: ${title}`);

  // The sample button must actually load a file and enable the controls.
  await page.locator('#sample-button').click();
  await page.locator('#file-panel').waitFor({ state: 'visible', timeout: 15_000 });
  const fileName = await page.locator('#file-name').textContent();
  if (!fileName?.includes('sample')) throw new Error(`Sample did not load: ${fileName}`);
  if (await page.locator('#compress-button').isDisabled()) {
    throw new Error('Compress button stayed disabled after loading a file');
  }

  // Presets must move the target controls.
  await page.locator('.chip[data-target-mb="50"]').click();
  const target = await page.locator('#target-number').inputValue();
  if (target !== '50') throw new Error(`Preset did not update target: ${target}`);

  if (errors.length) throw new Error(`Console errors:\n${errors.join('\n')}`);

  console.log('smoke: page loaded, compressor controls present, sample loaded, preset applied');
} catch (error) {
  failed = true;
  console.error('smoke failed:', error.message);
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

process.exit(failed ? 1 : 0);
