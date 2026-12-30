import test from 'node:test';
import assert from 'node:assert/strict';
import { DECK, CATEGORIES } from '../js/cards.js';
import { createHash } from 'node:crypto';
import { PLAYS, EPOCH, EDITIONS, buildCycle, cycleLength, dealFor, correctSlot, replay, shareText, streak, trickiest, dayNumber } from '../js/deal.js';
import { addDays, dayId } from '../js/time.js';

test('deck: every card is well formed and does not give its year away', () => {
  const seen = new Set();
  for (const [year, text, cat] of DECK) {
    assert.ok(Number.isInteger(year) && year >= -3000 && year <= 2026, `bad year: ${text}`);
    assert.ok(text.length >= 8 && text.length <= 80, `length ${text.length}: ${text}`);
    assert.ok(CATEGORIES[cat], `unknown category ${cat}: ${text}`);
    assert.ok(!seen.has(text), `duplicate: ${text}`);
    seen.add(text);
    assert.ok(!text.includes(String(Math.abs(year))), `year in text: ${text}`);
  }
  assert.ok(DECK.length >= 300);
});

test('deal: same day gives the same cards; different days differ', () => {
  const a = dealFor(DECK, '2027-01-15');
  assert.deepEqual(a, dealFor(DECK, '2027-01-15'));
  assert.notDeepEqual(a.dealt, dealFor(DECK, '2027-01-16').dealt);
});

test('deal: every day has one start card, 8 plays and no two cards from the same year', () => {
  for (let n = -40; n < 400; n++) {
    const d = dealFor(DECK, addDays(EPOCH, n));
    assert.equal(d.dealt.length, PLAYS);
    const years = [d.anchor, ...d.dealt].map((i) => DECK[i][0]);
    assert.equal(new Set(years).size, PLAYS + 1, `day ${n}`);
  }
});

test('deal: no card repeats within a cycle, except the encore', () => {
  for (let cycle = -2; cycle < 60; cycle++) {
    EDITIONS.forEach(({ cards }, e) => {
      const inPlay = DECK.slice(0, cards);
      const days = buildCycle(inPlay, cycle, e);
      assert.equal(days.length, cycleLength(inPlay));
      const fresh = days.flatMap((d) => [d.anchor, ...d.dealt.filter((i) => i !== d.encore)]);
      assert.equal(new Set(fresh).size, fresh.length, `edition ${e} cycle ${cycle}`);
    });
  }
});

test('deal: the last card is one of yesterday\'s new cards, back again', () => {
  const days = buildCycle(DECK, 3);
  assert.equal(days[0].encore, null);
  for (let i = 1; i < days.length; i++) {
    const y = days[i - 1];
    assert.equal(days[i].encore, trickiest(DECK, y));
    assert.equal(days[i].dealt.at(-1), days[i].encore);
    assert.ok(y.dealt.includes(days[i].encore) && days[i].encore !== y.encore);
  }
});

test('correctSlot: before, between and after', () => {
  assert.equal(correctSlot([1900], 1800), 0);
  assert.equal(correctSlot([1900], 1950), 1);
  assert.equal(correctSlot([-44, 1066, 1969], 79), 1);
  assert.equal(correctSlot([-44, 1066, 1969], 2001), 3);
});

test('replay: a perfect game scores 8 and the timeline ends up in order', () => {
  const deal = dealFor(DECK, '2026-12-20');
  const picks = [];
  for (let n = 0; n < PLAYS; n++) {
    const { line } = replay(DECK, deal, picks);
    picks.push(correctSlot(line.map((e) => DECK[e.idx][0]), DECK[deal.dealt[n]][0]));
  }
  const { line, results } = replay(DECK, deal, picks);
  assert.equal(results.filter(Boolean).length, PLAYS);
  const years = line.map((e) => DECK[e.idx][0]);
  assert.deepEqual(years, [...years].sort((a, b) => a - b));
});

test('replay: wrong picks score 0 but the timeline is still in order', () => {
  const deal = dealFor(DECK, '2026-12-21');
  const picks = [];
  for (let n = 0; n < PLAYS; n++) {
    const { line } = replay(DECK, deal, picks);
    const right = correctSlot(line.map((e) => DECK[e.idx][0]), DECK[deal.dealt[n]][0]);
    picks.push(right === 0 ? 1 : right - 1);
  }
  const { line, results } = replay(DECK, deal, picks);
  assert.equal(results.filter(Boolean).length, 0);
  const years = line.map((e) => DECK[e.idx][0]);
  assert.deepEqual(years, [...years].sort((a, b) => a - b));
  assert.ok(line.every((e) => e.how === 'anchor' || e.how === 'near'), 'every pick was one spot off');
});

test('shareText: number, score, streak and squares', () => {
  const marks = ['right', 'right', 'near', 'right', 'right', 'right', 'wrong', 'right'];
  assert.equal(shareText({ number: 2, marks, streak: 3, url: 'https://x/' }), 'Daily Dateline #2\n🗓️ 6/8 · 🔥 3\n🟩🟩🟨🟩🟩🟩🟥🟩\nhttps://x/');
  assert.equal(shareText({ number: 1, marks: Array(8).fill('right') }), 'Daily Dateline #1\n🗓️ 8/8 🎯\n🟩🟩🟩🟩🟩🟩🟩🟩');
});

test('shareText: spoils nothing, on any day and any way of playing', () => {
  for (let n = 0; n < 120; n++) {
    const day = addDays(EPOCH, n);
    const deal = dealFor(DECK, day);
    const picks = [];
    for (let i = 0; i < PLAYS; i++) picks.push((n * 7 + i * 3) % (i + 2));
    const { marks } = replay(DECK, deal, picks);
    const text = shareText({ number: dayNumber(day), marks, streak: 12, url: 'https://peterselj.github.io/dailydateline/' });
    // Nothing but the title, the score, the streak, squares and the link.
    assert.match(text, /^Daily Dateline #\d+\n🗓️ \d\/8( 🎯)? · 🔥 12\n(🟩|🟨|🟥){8}\nhttps:\/\/peterselj\.github\.io\/dailydateline\/$/u);
    for (const idx of [deal.anchor, ...deal.dealt]) {
      assert.ok(!text.includes(DECK[idx][1]));
      assert.ok(!text.includes(String(Math.abs(DECK[idx][0]))) || Math.abs(DECK[idx][0]) < 100);
    }
  }
});

test('streak: counts back from today, or from yesterday if today is unplayed', () => {
  const h = { '2026-12-18': '1', '2026-12-19': '1', '2026-12-20': '1' };
  assert.equal(streak(h, '2026-12-20', addDays), 3);
  assert.equal(streak(h, '2026-12-21', addDays), 3);
  assert.equal(streak(h, '2026-12-22', addDays), 0);
});

test('dayId: the day turns over at midnight Eastern', () => {
  assert.equal(dayId(Date.parse('2026-12-21T04:59:00Z')), '2026-12-20');
  assert.equal(dayId(Date.parse('2026-12-21T05:00:00Z')), '2026-12-21');
});

// What each edition deals, as a fingerprint of card numbers and years (wording
// can still be fixed). An edition's days run to the next edition, or 200 days.
// A fingerprint must never change once that edition's first day has been played.
const DEALT = ['e735d55bb0435ce2', '9b97afc40be99349'];
const fingerprint = (from, to) => {
  const days = [];
  for (let n = from; n < to; n++) {
    const d = dealFor(DECK, addDays(EPOCH, n));
    days.push([d.anchor, ...d.dealt].map((i) => `${i}:${DECK[i][0]}`).join(','));
  }
  return createHash('sha256').update(days.join('|')).digest('hex').slice(0, 16);
};

test('editions: new cards never change a day that is already in play', () => {
  assert.equal(EDITIONS.at(-1).cards, DECK.length, 'new cards need a new line in EDITIONS (js/deal.js)');
  assert.equal(EDITIONS.length, DEALT.length, 'record the new edition in DEALT');
  EDITIONS.forEach(({ from, cards }, e) => {
    const next = EDITIONS[e + 1];
    if (next) {
      assert.ok(next.cards > cards && next.from > from);
      assert.equal((next.from - from) % cycleLength(DECK.slice(0, cards)), 0, 'an edition starts where a cycle ends');
    }
    assert.equal(fingerprint(from, next ? next.from : from + 200), DEALT[e], `edition ${e} deals different cards than recorded`);
  });
});

test('editions: a later edition\'s cards never show up before its first day', () => {
  for (let n = -80; n < EDITIONS[1].from; n++) {
    const d = dealFor(DECK, addDays(EPOCH, n));
    assert.ok([d.anchor, ...d.dealt].every((i) => i < EDITIONS[0].cards), `day ${n}`);
  }
  assert.equal(dealFor(DECK, addDays(EPOCH, EDITIONS[1].from)).encore, null);
});
