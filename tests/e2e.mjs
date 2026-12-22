// The real page in a real browser at phone sizes: play a whole day, once all
// right and once all wrong, and check what the screen says.
// Run: npm run e2e   (screenshots land in tests/screens/)
// Playwright is borrowed from the dailyscatter checkout next door, or set
// PLAYWRIGHT_FROM to any folder that has it installed.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createServer } from './server.mjs';
import { DECK } from '../js/cards.js';
import { PLAYS, dealFor, correctSlot, replay } from '../js/deal.js';

const from = process.env.PLAYWRIGHT_FROM ?? new URL('../../dailyscatter/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const { chromium, devices } = createRequire(from + '/')('playwright');
const strip = ({ defaultBrowserType, ...d }) => d;

const server = createServer();
await new Promise((r) => server.listen(0, r));
const BASE = `http://localhost:${server.address().port}`;
const OUT = 'tests/screens/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const DAY = '2026-12-20';
const NOON = new Date(`${DAY}T12:00:00-05:00`);
const deal = dealFor(DECK, DAY);

const noSideScroll = async (p, where) => {
  const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(over <= 0, `${where}: page scrolls sideways by ${over}px`);
};

async function play(p, wrong, shots) {
  const picks = [];
  for (let n = 0; n < PLAYS; n++) {
    const { line } = replay(DECK, deal, picks);
    const right = correctSlot(line.map((e) => DECK[e.idx][0]), DECK[deal.dealt[n]][0]);
    const slot = wrong ? (right === 0 ? 1 : right - 1) : right;
    picks.push(slot);
    assert.equal(await p.locator('.slot').count(), line.length + 1, 'one spot between every pair of cards');
    assert.ok((await p.innerText('.now-text')).includes(DECK[deal.dealt[n]][1]), 'shows the card being dealt');
    assert.equal(await p.locator('[data-act=lock]').count(), 0, 'no Lock button before a spot is picked');
    if (shots && n === 3) await p.screenshot({ path: `${OUT}${shots}-1-choose.png` });
    await p.click(`[data-slot="${slot}"]`);
    if (shots && n === 3) await p.screenshot({ path: `${OUT}${shots}-2-picked.png` });
    await p.click('[data-act=lock]');
    const verdict = await p.innerText('.verdict-line');
    assert.equal(verdict.includes('Right'), !wrong, `card ${n + 1} verdict`);
    assert.equal(await p.locator('.miss').count(), wrong ? 1 : 0);
    // The timeline on screen is in true order whatever was picked.
    const years = (await p.locator('.row .year').allInnerTexts()).map((t) => (t.endsWith('BC') ? -parseInt(t, 10) : parseInt(t, 10)));
    assert.deepEqual(years, [...years].sort((a, b) => a - b), 'timeline in order');
    assert.equal(years.length, n + 2);
    await noSideScroll(p, `card ${n + 1}`);
    if (shots && n === 3) { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}${shots}-3-verdict.png` }); }
    await p.click('[data-act=next]');
  }
}

const PHONES = [
  ['iphone13', strip(devices['iPhone 13']), 'light'],
  ['iphone-se', strip(devices['iPhone SE']), 'dark'],
  ['narrow-320', { ...strip(devices['iPhone 13']), viewport: { width: 320, height: 568 } }, 'light'],
];
for (const [name, device, colorScheme] of PHONES) {
  for (const wrong of [false, true]) {
    const ctx = await browser.newContext({ ...device, colorScheme, baseURL: BASE });
    await ctx.clock.install({ time: NOON });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('/');
    await p.waitForSelector('.now');
    assert.ok((await p.innerText('.top')).includes('Sun, Dec 20'));
    await noSideScroll(p, 'start');
    const shots = wrong ? (name === 'iphone13' ? `${name}-wrong` : null) : name;
    await play(p, wrong, shots);
    assert.equal((await p.innerText('.score')).replace(/\s+/g, ' ').trim(), `${wrong ? 0 : PLAYS} of ${PLAYS}`);
    await noSideScroll(p, 'result');
    if (shots) await p.screenshot({ path: `${OUT}${shots}-4-result.png`, fullPage: true });

    // A reload keeps the finished game: no second try.
    await p.reload();
    await p.waitForSelector('.result');
    assert.equal(await p.locator('.slot').count(), 0);

    // Share falls back to copying when there is no share sheet.
    if (!wrong) {
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
      await p.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
      await p.click('[data-act=share]');
      await p.waitForFunction(() => document.querySelector('#toast.show') || document.querySelector('#copybox textarea'));
    }

    // Tomorrow brings new cards and a fresh board.
    await ctx.clock.setFixedTime(new Date('2026-12-21T09:00:00-05:00'));
    await p.reload();
    await p.waitForSelector('.now');
    assert.ok((await p.innerText('.top')).includes('Mon, Dec 21'));
    assert.equal(await p.locator('.row').count(), 1);
    assert.deepEqual(errors, [], 'no page errors');
    await ctx.close();
    console.log(`ok  ${name} ${wrong ? 'all wrong' : 'all right'}`);
  }
}

// Leaving mid-game and coming back resumes on the same card.
{
  const ctx = await browser.newContext({ ...PHONES[0][1], baseURL: BASE });
  await ctx.clock.install({ time: NOON });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.click('[data-slot="0"]');
  await p.click('[data-act=lock]');
  await p.reload();
  await p.waitForSelector('.now');
  assert.ok((await p.innerText('.count')).startsWith('CARD 2 OF 8') || (await p.innerText('.count')).toLowerCase().startsWith('card 2 of 8'));
  await ctx.close();
  console.log('ok  resume mid-game');
}

await browser.close();
server.close();
console.log('e2e passed');
