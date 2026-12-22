// Draws the home-screen icons and the link-preview image (the picture a chat
// shows when the game's address is pasted in). Run: node tools/make-art.mjs
// Only needed when the look changes; the PNGs in icons/ are committed.
import { createRequire } from 'node:module';
const from = process.env.PLAYWRIGHT_FROM ?? new URL('../../dailyscatter/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const { chromium } = createRequire(from + '/')('playwright');

const FONT = `ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, sans-serif`;
const C = { bg: '#f6efe3', card: '#fffaf3', ink: '#1e2742', line: '#e7dccb', accent: '#e0503a', ok: '#2c8a57', near: '#e0a030', no: '#c4432f', muted: '#6c6f7c' };

// A made-up result, so the picture gives away no real day.
const SAMPLE = ['ok', 'ok', 'near', 'ok', 'no', 'ok', 'ok', 'near'];
const og = `<body style="margin:0;width:1200px;height:630px;background:${C.bg};font-family:${FONT};color:${C.ink};display:flex;align-items:center">
  <div style="padding:0 0 0 90px;width:640px">
    <div style="font-size:34px;font-weight:800;letter-spacing:.14em;color:${C.accent}">A DAILY GAME</div>
    <div style="font-size:112px;font-weight:800;line-height:1;margin:14px 0 26px;letter-spacing:-.02em">Daily<br>Dateline</div>
    <div style="font-size:38px;color:${C.muted};line-height:1.25">Eight cards. One timeline.<br>New every day.</div>
    <div style="display:flex;gap:12px;margin-top:40px">${SAMPLE.map((s) => `<i style="width:52px;height:52px;border-radius:12px;background:${C[s]}"></i>`).join('')}</div>
  </div>
  <div style="position:relative;flex:1;height:630px">
    <div style="position:absolute;left:70px;top:0;bottom:0;width:8px;background:${C.line}"></div>
    ${[['1776', 70, C.ok, -2], ['?', 205, C.accent, 3], ['1969', 340, C.ok, -1], ['2007', 475, C.near, 2]].map(([y, top, col, rot]) => `
      <div style="position:absolute;left:56px;top:${top + 34}px;width:36px;height:36px;border-radius:50%;background:${col};border:6px solid ${C.bg};box-sizing:border-box"></div>
      <div style="position:absolute;left:120px;top:${top}px;width:330px;height:104px;border-radius:24px;background:${y === '?' ? C.accent : C.card};border:${y === '?' ? `4px dashed ${C.card}` : `3px solid ${C.line}`};box-sizing:border-box;transform:rotate(${rot}deg);display:flex;align-items:center;padding:0 30px;gap:22px;box-shadow:0 10px 30px rgba(30,39,66,.10)">
        <b style="font-size:50px;color:${y === '?' ? '#fff' : col}">${y}</b>
        <span style="flex:1;display:grid;gap:10px"><i style="height:12px;border-radius:9px;background:${y === '?' ? 'rgba(255,255,255,.7)' : C.line}"></i><i style="height:12px;width:60%;border-radius:9px;background:${y === '?' ? 'rgba(255,255,255,.7)' : C.line}"></i></span>
      </div>`).join('')}
  </div></body>`;

const icon = (px) => `<body style="margin:0;width:${px}px;height:${px}px;background:${C.bg};position:relative;overflow:hidden">
  <div style="position:absolute;left:${px * 0.24}px;top:0;bottom:0;width:${px * 0.06}px;background:${C.ink}"></div>
  ${[[0.14, C.ok], [0.41, C.accent], [0.68, C.near]].map(([t, col]) => `
    <div style="position:absolute;left:${px * 0.17}px;top:${px * (t + 0.03)}px;width:${px * 0.2}px;height:${px * 0.2}px;border-radius:50%;background:${col};border:${px * 0.035}px solid ${C.bg};box-sizing:border-box"></div>
    <div style="position:absolute;left:${px * 0.44}px;top:${px * t}px;width:${px * 0.44}px;height:${px * 0.2}px;border-radius:${px * 0.05}px;background:${col}"></div>`).join('')}
</body>`;

const browser = await chromium.launch();
const shot = async (html, width, height, path) => {
  const p = await browser.newPage({ viewport: { width, height } });
  await p.setContent(`<!doctype html><html>${html}</html>`);
  await p.screenshot({ path });
  await p.close();
  console.log('wrote', path);
};
await shot(og, 1200, 630, 'icons/og.png');
await shot(icon(512), 512, 512, 'icons/icon-512.png');
await shot(icon(192), 192, 192, 'icons/icon-192.png');
await shot(icon(180), 180, 180, 'icons/apple-touch-icon.png');
await browser.close();
