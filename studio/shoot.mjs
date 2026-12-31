// Renders a list of scenes to PNG.

import fs from 'node:fs';
import { createRequire } from 'node:module';

const puppeteer = createRequire(new URL('../web/package.json', import.meta.url))('puppeteer-core');
const [, , out, ...shots] = process.argv;
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  channel: 'chrome',
  headless: true,
  protocolTimeout: 900_000,
  args: [
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-webgpu',
    '--force_high_performance_gpu',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
});
for (const shot of shots) {
  const [name, query = ''] = shot.split('?');
  const q = new URLSearchParams(query);
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log(name, 'ERROR', e.message));
  page.on('console', (m) => {
    const t = m.text();
    if (/done in|error|Error|warn/i.test(t) || process.env.LOUD) console.log(name, t.slice(0, 400));
  });
  await page.setViewport({ width: Number(q.get('w') ?? 1440), height: Number(q.get('h') ?? 900) });
  await page.goto(`http://localhost:5190/?${query}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction('window.finished === true', {
      timeout: Number(process.env.WAIT ?? 110_000),
      polling: 200,
    });
  } catch {
    console.log(name, 'not finished in time, taking what there is');
  }
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({
    path: `${out}/${name}.png`,
    type: 'png',
    omitBackground: q.get('scene') === 'phone',
  });
  const meta = await page.evaluate(() => window.meta ?? null);
  if (meta && q.get('layer') === 'height')
    fs.writeFileSync(
      `${out}/${name}.json`,
      JSON.stringify(meta, (k, v) => (typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : v)),
    );
  await page.close();
}
await browser.close();
