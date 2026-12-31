// Accessible names, target sizes and heading structure.

import puppeteer from 'puppeteer-core';
const url = process.argv[2],
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  b = await puppeteer.launch({ channel: 'chrome', headless: true }),
  p = await b.newPage();
await p.setViewport({ width: 1280, height: 850 });
let bad = 0;
const look = async (name) => {
  const r = await p.evaluate(() => {
    const seen = (e) => e.getClientRects().length && !e.closest('[inert],[aria-hidden="true"]'),
      out = [];
    for (const e of document.querySelectorAll('button,a,input,[role=switch]')) {
      if (!seen(e)) continue;
      const n = e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.textContent.trim();
      if (!n) out.push('no name: ' + e.outerHTML.slice(0, 90));
      const box = e.getBoundingClientRect();
      if (box.height < 24 || box.width < 24)
        out.push(`small target ${Math.round(box.width)}x${Math.round(box.height)}: ${n}`);
    }
    const h = [...document.querySelectorAll('h1:not([aria-level="2"])')].filter(seen).length;
    if (h > 1) out.push(`${h} main titles`);
    return out;
  });
  for (const x of r) {
    bad++;
    console.log(`${name}: ${x}`);
  }
};
const tap = (t) =>
  p.evaluate(
    (t) =>
      [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === t)?.click(),
    t,
  );
await p.goto(`${url}/?look=simple`);
await wait(700);
await look('front');
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await wait(300);
await look('front on a phone');
await p.setViewport({ width: 1280, height: 850 });
await p.goto(`${url}/how`);
await wait(300);
await look('how');
await p.goto(`${url}/try?look=simple`);
await wait(700);
await look('locked home');
for (const c of '258013') await p.keyboard.press(c);
await wait(1700);
await look('home');
await tap('Activity');
await wait(200);
await look('activity');
await p.click('.flip');
await wait(400);
const t = await p.evaluate(() => document.querySelector('main').innerText);
if (!/Anyone can read/.test(t) || /184,300|2,500/.test(t) || !/0x/.test(t)) {
  bad++;
  console.log('everyone else sees too much:', t.slice(0, 200));
}
if (process.argv[3]) await p.screenshot({ path: process.argv[3], type: 'jpeg', quality: 85 });
await tap('Home');
await wait(150);
for (const s of ['Add', 'Send', 'Receive', 'Withdraw']) {
  await tap(s);
  await wait(300);
  await look(s);
}
await p.click('.chip.who');
await wait(250);
await look('account menu');
await p.keyboard.press('Escape');
await tap('Settings');
await wait(200);
await look('security');
await tap('Proof of funds');
await wait(200);
await look('proof');
console.log(bad ? `${bad} to fix` : 'all reachable');
await b.close();
