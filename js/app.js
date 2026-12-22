// The page. All rules live in deal.js; this file draws the screen and remembers
// today's picks on this phone.
import { DECK, CATEGORIES } from './cards.js';
import { PLAYS, dealFor, replay, shareText, streak, yearLabel, dayNumber } from './deal.js';
import { dayId, dayLabel, addDays } from './time.js';
import { SITE_URL } from './config.js';

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Storage can be missing or blocked (private tabs, embedded previews). The
// game still plays without it; it just won't remember after a reload.
const memory = {};
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v === null ? (memory[key] ?? fallback) : JSON.parse(v); }
    catch { return memory[key] ?? fallback; }
  },
  set(key, value) {
    memory[key] = value;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* in memory only */ }
  },
};
const PICKS = (day) => `dateline:v1:picks:${day}`;
const HISTORY = 'dateline:v1:history';

// #d2026-12-19 plays another day as practice: nothing is saved.
function practiceDay() {
  const m = /^#d(\d{4}-\d{2}-\d{2})$/.exec(location.hash);
  return m && m[1] !== dayId() ? m[1] : null;
}

const state = { today: null, day: null, practice: false, deal: null, picks: [], choice: null, reveal: false };

function load() {
  state.today = dayId();
  const other = practiceDay();
  state.practice = !!other;
  state.day = other ?? state.today;
  state.deal = dealFor(DECK, state.day);
  const saved = state.practice ? [] : store.get(PICKS(state.day), []);
  state.picks = Array.isArray(saved) ? saved.slice(0, PLAYS) : [];
  state.choice = null;
  state.reveal = false;
  render();
  window.scrollTo(0, 0);
}

function save() {
  if (state.practice) return;
  store.set(PICKS(state.day), state.picks);
  if (state.picks.length === PLAYS) {
    const { results } = replay(DECK, state.deal, state.picks);
    store.set(HISTORY, { ...store.get(HISTORY, {}), [state.day]: results.map((r) => (r ? 1 : 0)).join('') });
  }
}

const cardOf = (idx) => ({ year: DECK[idx][0], text: DECK[idx][1], icon: CATEGORIES[DECK[idx][2]] ?? '' });

function dots(marks) {
  return `<div class="dots" aria-label="${marks.filter((m) => m === 'right').length} right so far">${
    Array.from({ length: PLAYS }, (_, i) => `<i class="${i < marks.length ? marks[i] : i === marks.length ? 'cur' : ''}"></i>`).join('')
  }</div>`;
}

function slotLabel(line, k) {
  const y = (i) => yearLabel(cardOf(line[i].idx).year);
  if (k === 0) return `Before ${y(0)}`;
  if (k === line.length) return `After ${y(k - 1)}`;
  return `Between ${y(k - 1)} and ${y(k)}`;
}

function row(entry, extra = '') {
  const c = cardOf(entry.idx);
  return `<li class="row ${entry.how} ${extra}"><span class="year">${yearLabel(c.year)}</span><span class="what">${c.icon} ${esc(c.text)}</span></li>`;
}

function timeline(line, { slots = false, fresh = -1, miss = null } = {}) {
  const out = ['<ol class="line">', '<li class="edge">⬆ Earlier</li>'];
  const missAt = miss === null ? -1 : miss; // index in the line the marker sits before
  for (let k = 0; k <= line.length; k++) {
    if (k === missAt) out.push('<li class="miss">✗ You put it here</li>');
    if (slots) {
      const picked = state.choice === k;
      const c = cardOf(state.deal.dealt[state.picks.length]);
      out.push(`<li class="slot${picked ? ' picked' : ''}"><button type="button" data-act="choose" data-slot="${k}" aria-pressed="${picked}">${
        picked ? `<span class="ghost">${c.icon} ${esc(c.text)}</span><span class="where">${slotLabel(line, k)}</span>` : `<span class="where">${slotLabel(line, k)}</span>`
      }</button></li>`);
    }
    if (k < line.length) out.push(row(line[k], k === fresh ? 'fresh' : ''));
  }
  out.push('<li class="edge">Later ⬇</li>', '</ol>');
  return out.join('');
}

function render() {
  const { deal, picks } = state;
  const { line, results, marks } = replay(DECK, deal, picks);
  const head = `<header class="top"><h1>Daily Dateline</h1><span class="date">${state.practice ? 'Practice · ' : `#${dayNumber(state.day)} · `}${dayLabel(state.day)}</span></header>`;
  let body;

  if (state.reveal) {
    const n = picks.length - 1;
    const at = line.findIndex((e) => e.n === n);
    const entry = line[at];
    const c = cardOf(entry.idx);
    const right = entry.how === 'right';
    // Where the wrong pick was, in terms of the timeline with the card now in it.
    const miss = right ? null : entry.picked < at ? entry.picked : entry.picked + 1;
    const near = entry.how === 'near';
    body = `${dots(marks)}
      <section class="now verdict ${entry.how}">
        <div class="verdict-line">${right ? '✓ Right!' : near ? '✗ So close: one spot off' : '✗ Not quite'}</div>
        <div class="now-text">${c.icon} ${esc(c.text)}</div>
        <div class="answer">${right ? '' : 'It was '}<b>${yearLabel(c.year)}</b>${right ? '' : '. Moved to the right spot.'}</div>
        <button type="button" class="primary" data-act="next">${picks.length === PLAYS ? 'See my score' : 'Next card'}</button>
      </section>
      ${timeline(line, { fresh: at, miss })}`;
  } else if (picks.length < PLAYS) {
    const idx = deal.dealt[picks.length];
    const c = cardOf(idx);
    body = `${dots(marks)}
      <section class="now">
        <div class="count">Card ${picks.length + 1} of ${PLAYS}${idx === deal.encore ? ' <span class="chip">↩ Back from yesterday</span>' : ''}</div>
        <div class="now-text">${c.icon} ${esc(c.text)}</div>
        ${state.choice === null
          ? '<div class="hint">When did this happen? Tap its spot on the timeline.</div>'
          : `<button type="button" class="primary" data-act="lock">Lock it in</button>`}
      </section>
      ${timeline(line, { slots: true })}`;
  } else {
    const score = results.filter(Boolean).length;
    const history = store.get(HISTORY, {});
    const run = state.practice ? 0 : streak(history, state.today, addDays);
    const cheer = score === PLAYS ? 'Perfect!' : score >= PLAYS - 2 ? 'Nicely done!' : score >= PLAYS / 2 ? 'Not bad!' : 'Tough set today.';
    body = `<section class="result">
        <div class="score"><b>${score}</b> of ${PLAYS}</div>
        <div class="cheer">${cheer}</div>
        ${dots(marks)}
        <div class="key"><span><i class="right"></i>right</span><span><i class="near"></i>one spot off</span><span><i class="wrong"></i>further off</span></div>
        ${state.practice
          ? '<p class="muted">Practice round. It doesn’t count.</p><button type="button" class="primary" data-act="today">Back to today</button>'
          : `<button type="button" class="primary" data-act="share">Share my score</button>
             <p class="muted">${run > 1 ? `${run} days in a row. ` : ''}New cards at midnight Eastern.</p>`}
        <div id="copybox"></div>
      </section>
      <h2 class="sub">${state.practice ? 'The' : 'Today’s'} timeline</h2>
      ${timeline(line)}
      <p class="foot"><a href="#d${addDays(state.day, -1)}" data-act="practice">Play the day before as practice</a></p>`;
  }
  app.innerHTML = head + body;
}

let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

async function share() {
  const { marks } = replay(DECK, state.deal, state.picks);
  const run = streak(store.get(HISTORY, {}), state.today, addDays);
  const text = shareText({ number: dayNumber(state.day), marks, streak: run, url: SITE_URL });
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
  } catch (e) {
    if (e?.name === 'AbortError') return; // they closed the share sheet
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied. Paste it in the family chat.');
  } catch {
    const box = document.getElementById('copybox');
    box.innerHTML = '<p class="muted">Copy this into the family chat:</p><textarea readonly rows="4"></textarea>';
    const ta = box.querySelector('textarea');
    ta.value = text;
    ta.focus();
    ta.select();
  }
}

app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'choose') {
    state.choice = Number(el.dataset.slot);
    render();
  } else if (act === 'lock' && state.choice !== null) {
    state.picks = [...state.picks, state.choice];
    state.choice = null;
    state.reveal = true;
    save();
    render();
    document.querySelector('.row.fresh')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } else if (act === 'next') {
    state.reveal = false;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (act === 'share') {
    share();
  } else if (act === 'today') {
    location.hash = '';
  }
});

window.addEventListener('hashchange', load);
// A phone left open past midnight picks up the new day when it comes back.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dayId() !== state.today) load();
});

load();
