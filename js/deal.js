// The rules, as pure functions: which cards a day gets, where a card belongs,
// and the score. No clock and no page in here, so `npm test` covers all of it.
//
// A day is one starting card on the timeline plus PLAYS cards dealt one at a
// time. Everyone gets the same cards in the same order. Because a wrong card is
// moved to its right place, everyone also sees the same timeline for the next
// card, so scores compare fairly.
//
// The deck is shuffled once per cycle and dealt out day by day, so no card
// repeats inside a cycle, with one exception on purpose: each day's last card
// is yesterday's trickiest card, back for a second try.
import { daysBetween } from './time.js';

export const EPOCH = '2026-12-20'; // day 0
export const PLAYS = 8;            // cards you place each day

// The deck grows in editions, so that adding cards never changes a day that is
// already being played. An edition says from which day number (EPOCH is 0) how
// many cards from the front of the deck are in play. New cards go at the end of
// the deck with a new line here, starting where a cycle of the edition before
// ends. `npm test` holds every edition to its recorded deals.
export const EDITIONS = [
  { from: 0, cards: 341 },
  { from: 40, cards: 966 }, // Jan 29, 2027
];

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffledIndices(n, seed) {
  const rnd = mulberry32(seed);
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// How many days one shuffle of the deck lasts. Each day uses PLAYS new cards
// (the first day of a cycle uses one more). Two days are held back so a day
// never comes up short when same-year cards have to be skipped.
export function cycleLength(deck) {
  return Math.floor((deck.length - 1) / PLAYS) - 2;
}

// Yesterday's trickiest card: the one whose year sat closest to a neighbour on
// the finished timeline. Ties go to the card dealt later.
export function trickiest(deck, day) {
  const all = [day.anchor, ...day.dealt];
  let best = null, bestGap = Infinity;
  for (const idx of day.dealt) {
    if (idx === day.encore) continue;
    const gap = Math.min(...all.filter((o) => o !== idx).map((o) => Math.abs(deck[o][0] - deck[idx][0])));
    if (gap <= bestGap) { best = idx; bestGap = gap; }
  }
  return best;
}

const cycles = new Map();
// Every day of one cycle: [{ anchor, dealt: [card index...], encore }]
export function buildCycle(deck, cycle, edition = 0) {
  const key = `${deck.length}:${edition}:${cycle}`;
  if (cycles.has(key)) return cycles.get(key);
  const seed = 0x9e3779b9 ^ Math.imul(cycle + 1, 0x85ebca6b) ^ Math.imul(edition, 0xc2b2ae35);
  const pool = shuffledIndices(deck.length, seed >>> 0);
  const days = [];
  const length = cycleLength(deck);
  let prev = null;
  while (days.length < length) {
    const encore = prev ? trickiest(deck, prev) : null;
    const need = 1 + PLAYS - (encore === null ? 0 : 1);
    // No two cards on one day share a year, so every card has exactly one right spot.
    const years = new Set(encore === null ? [] : [deck[encore][0]]);
    const at = [];
    for (let i = 0; i < pool.length && at.length < need; i++) {
      const y = deck[pool[i]][0];
      if (!years.has(y)) { years.add(y); at.push(i); }
    }
    if (at.length < need) throw new Error(`cycle ${cycle} ran out of cards on day ${days.length}`);
    const picked = at.map((i) => pool[i]);
    for (let k = at.length - 1; k >= 0; k--) pool.splice(at[k], 1);
    prev = { anchor: picked[0], dealt: [...picked.slice(1), ...(encore === null ? [] : [encore])], encore };
    days.push(prev);
  }
  cycles.set(key, days);
  return days;
}

// The deal for a calendar day.
export function dealFor(deck, dayId) {
  const n = daysBetween(EPOCH, dayId);
  let e = 0;
  while (e + 1 < EDITIONS.length && n >= EDITIONS[e + 1].from) e++;
  const inPlay = deck.slice(0, EDITIONS[e].cards);
  const length = cycleLength(inPlay);
  const since = n - EDITIONS[e].from;
  const cycle = Math.floor(since / length);
  return buildCycle(inPlay, cycle, e)[since - cycle * length];
}

// Slot k means "just before the k-th card on the timeline"; the last slot is
// after everything. `years` is the timeline, oldest first.
export function correctSlot(years, year) {
  let k = 0;
  while (k < years.length && years[k] < year) k++;
  return k;
}

// Play back a day's picks. Returns the timeline as it now stands (oldest first)
// and how each pick went. A wrong card still lands in its right place.
// 'near' is a wrong pick exactly one spot away from the right one.
export function replay(deck, deal, picks) {
  const line = [{ idx: deal.anchor, how: 'anchor' }];
  const results = [];
  const marks = [];
  picks.forEach((slot, n) => {
    const idx = deal.dealt[n];
    const right = correctSlot(line.map((e) => deck[e.idx][0]), deck[idx][0]);
    results.push(slot === right);
    const off = Math.abs(slot - right);
    marks.push(off === 0 ? 'right' : off === 1 ? 'near' : 'wrong');
    line.splice(right, 0, { idx, how: marks[n], n, picked: slot });
  });
  return { line, results, marks };
}

export const yearLabel = (y) => (y < 0 ? `${-y} BC` : String(y));

// The game's number: day 1 is EPOCH.
export const dayNumber = (dayId) => daysBetween(EPOCH, dayId) + 1;

// The message for the family chat. Like Wordle's, it is squares only, one per
// card in the order dealt (green right, yellow one spot off, red further off).
// It carries no card, no year and no place on the timeline, so it spoils
// nothing for someone who hasn't played.
const SQUARES = { right: '🟩', near: '🟨', wrong: '🟥' };
export function shareText({ number, marks, streak = 0, url = '' }) {
  const score = marks.filter((m) => m === 'right').length;
  const out = [
    `Daily Dateline #${number}`,
    `🗓️ ${score}/${marks.length}${score === marks.length ? ' 🎯' : ''}${streak > 1 ? ` · 🔥 ${streak}` : ''}`,
    marks.map((m) => SQUARES[m]).join(''),
  ];
  if (url) out.push(url);
  return out.join('\n');
}

// Days in a row finished, counting back from today (or from yesterday if today
// isn't played yet).
export function streak(history, today, addDays) {
  let d = history[today] ? today : addDays(today, -1);
  let n = 0;
  while (history[d]) { n++; d = addDays(d, -1); }
  return n;
}
