# dailydateline (Daily Dateline)

A daily timeline game for one family, played on phones. A static site with no build step, no
dependencies and no server: every phone works out the day's cards from the date.

The players are the same family as dailyscatter, some of them not technical. Keep every screen
simple: no new steps, logins, banners or redirects.

## How a day works

- `js/deal.js` holds all the rules as pure functions. One start card plus 8 dealt cards a day,
  the same for everyone, turning over at midnight Eastern (`js/config.js`).
- A wrong card is moved to its right place, so everyone plays every card against the same timeline.
- The deck is shuffled once per cycle with no repeats, except that each day's last card is
  yesterday's trickiest card back again. A cycle is about one day per 8 cards: 40 days for the
  first 341 cards (to Jan 28, 2027), then 118 days for the 966-card deck.
- Picks are kept in the phone's own storage. There is no shared scoreboard; people share a
  Wordle-style line of squares (green right, yellow one spot off, red further off) into the family chat.
  `shareText` must never carry a card, a year or a place on the timeline; a unit test holds it to that.

## Instruments

- `npm test`: the rules and the deck's mechanical checks (`node --test`).
- `npm run e2e`: the real page in Chromium at three phone sizes, a full day played all right and
  all wrong. Borrows Playwright from `../dailyscatter/node_modules`. Screenshots in `tests/screens/`.
- `npm run serve`: local play at http://localhost:8123.

## The deck (`js/cards.js`)

- One well-known event, one undisputed year, and wording that says which moment is meant
  ("opens on Broadway", "is published"). When in doubt, leave the card out.
- The deck grows in editions (`EDITIONS` in `js/deal.js`), so new cards never change a day already
  in play. To add cards: put them at the end of `DECK`, add an `EDITIONS` line that starts where a
  cycle of the last edition ends, and record its fingerprint in `DEALT` in `tests/unit.test.mjs`
  (`npm test` fails until all three are done, and prints the fingerprint).
- Never remove or reorder a card, or change its year, once its edition has started: that changes
  days people have played. Fixing wording is safe at any time.

## Publishing

- Live at https://peterselj.github.io/dailydateline/ from `main` (GitHub Pages, branch deploy, no
  build). A push to `main` is a deploy. Pages caches for about 10 minutes.
- Outside judge after a push: fetch the live page with a cache-buster and look for a string from
  the change.
- `node tools/make-art.mjs` redraws the icons and the link-preview image in `icons/`.
