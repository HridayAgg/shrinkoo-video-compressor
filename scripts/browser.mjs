import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

/** Find the Chromium that Playwright already cached, or use CHROME_PATH. */
export function findChromium() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = join(homedir(), '.cache', 'ms-playwright');
  let entries;
  try {
    entries = readdirSync(cache);
  } catch {
    return null;
  }
  const candidates = [];
  for (const entry of entries) {
    if (!entry.startsWith('chromium-')) continue;
    candidates.push(join(cache, entry, 'chrome-linux64', 'chrome'));
    candidates.push(join(cache, entry, 'chrome-linux', 'chrome'));
    candidates.push(join(cache, entry, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'));
    candidates.push(join(cache, entry, 'chrome-win', 'chrome.exe'));
  }
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export async function launchBrowser() {
  const executablePath = findChromium();
  if (!executablePath) {
    throw new Error(
      'No Chromium found. Run `npx playwright install chromium` or set CHROME_PATH.',
    );
  }
  return chromium.launch({ executablePath, headless: true });
}
