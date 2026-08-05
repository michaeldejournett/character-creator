/**
 * Rasterize produced sheets so they can be looked at, not just measured.
 *
 * Chromium's built-in viewer does the rendering. That is deliberate: it reads
 * the appearance streams the same way a player's browser will, so what lands in
 * the PNG is what they would actually get.
 */

import { chromium } from 'playwright-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PAGES = 3; // the 5e fillable sheet

export async function renderPdfs(written, outDir, { pages = PAGES } = {}) {
  if (!written.length) return;

  let browser;
  try {
    browser = await chromium.launch({ channel: 'chromium' });
  } catch (err) {
    console.log(`\n  (skipping PNGs: ${err.message.split('\n')[0]})`);
    return;
  }

  // Tall enough to hold a whole sheet page at page-fit, so nothing is cropped.
  const context = await browser.newContext({ viewport: { width: 1240, height: 1600 } });
  const page = await context.newPage();

  for (const { name, file } of written) {
    const url = pathToFileURL(file).href;
    for (let n = 1; n <= pages; n++) {
      try {
        // A fragment change alone will not reload a file:// PDF, so the viewer
        // would keep showing page 1 for every screenshot. Clear it first.
        await page.goto('about:blank');
        await page.goto(`${url}#toolbar=0&navpanes=0&page=${n}&zoom=page-fit`, {
          waitUntil: 'load',
        });
        // The viewer paints asynchronously after load; no event marks it done.
        await page.waitForTimeout(2000);
        const png = path.join(outDir, `${name}-p${n}.png`);
        await page.screenshot({ path: png });
      } catch (err) {
        console.log(`  (page ${n} of ${name} did not render: ${err.message.split('\n')[0]})`);
      }
    }
  }

  await browser.close();
  console.log(`\n  PNGs written for ${written.map((w) => w.name).join(', ')}`);
}
