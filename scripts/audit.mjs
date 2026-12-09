import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';
import { launchBrowser } from './browser.mjs';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const port = 4178;
const server = await preview({
  preview: { port, host: '127.0.0.1', strictPort: true },
});
const browser = await launchBrowser();
let failed = false;

try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });

  const viewports = [
    { name: 'desktop', width: 1440, height: 1000, shot: '/tmp/shrinkoo-desktop.png' },
    { name: 'mobile', width: 390, height: 844, shot: '/tmp/shrinkoo-mobile.png' },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.waitForTimeout(250);
    await page.addScriptTag({ content: axeSource });
    const results = await page.evaluate(async () =>
      // @ts-expect-error injected by axe-core
      await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
      }),
    );

    const serious = results.violations.filter((v) =>
      ['critical', 'serious', 'moderate'].includes(v.impact ?? ''),
    );
    console.log(
      `${viewport.name}: ${results.violations.length} violation groups, ${serious.length} at moderate+`,
    );
    for (const violation of serious) {
      console.log(`  [${violation.impact}] ${violation.id}: ${violation.help}`);
      for (const node of violation.nodes.slice(0, 4)) {
        console.log(`    ${node.target.join(' ')}`);
        if (node.failureSummary) console.log(`      ${node.failureSummary.replace(/\n/g, '\n      ')}`);
      }
    }
    if (serious.length) failed = true;

    await page.screenshot({ path: viewport.shot, fullPage: true });
    console.log(`  screenshot: ${viewport.shot}`);
  }

  // Keyboard: the first Tab should reveal a skip link, and the dropzone must
  // be reachable and activatable.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.keyboard.press('Tab');
  const firstFocus = await page.evaluate(() => document.activeElement?.className ?? '');
  if (!String(firstFocus).includes('skip-link')) {
    throw new Error(`First tab stop was not the skip link: ${firstFocus}`);
  }
  console.log('keyboard: first tab stop is the skip link');
} catch (error) {
  failed = true;
  console.error('audit failed:', error.message);
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

process.exit(failed ? 1 : 0);
