// Renders each .post in posts.html to a PNG (1100x658, 2x by default).
// Usage: node marketing/posts/render.js [scale]
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const scale = Number(process.argv[2] || 2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: scale });
  await page.goto('file://' + path.join(__dirname, 'posts.html'));
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  for (const el of await page.$$('.post')) {
    const id = await el.getAttribute('id');
    await el.screenshot({ path: path.join(__dirname, `${id}.png`) });
  }
  await browser.close();
})();
