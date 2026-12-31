// Renders the social preview image.

import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1.5 });
await page.goto(`${process.argv[2]}/?look=simple`, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({
  content:
    '.site-top nav, .site-top .right, .film .ways { display: none !important } .film h1 { font-size: 118px !important } .film .first p { font-size: 24px !important; max-width: 17em !important } .film .first { bottom: 44px !important }',
});
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 86 });
await browser.close();
console.log('og.jpg made');
