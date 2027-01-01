---
status: landed
opened: 2026-12-23
priority: P2
writable:
  - tests/build.spec.ts
  - playwright.config.ts
  - src/app/planet.element.tsx
  - src/app/engine/services.ts
  - PLAN.md
  - docs/plans/build-spec-passes-first-try.md
---

# The build queue's e2e passes on its first try

## Problem

`tests/build.spec.ts` fails its first try in Chromium and passes on the retry. It did so in each of
the nine CI runs checked on 2026-12-23, `main` included. The retry hides it: the check is green, and
nobody knows whether the first click fails for the test or for a player.

## Decisions

- **Find the cause before changing the test.** If a player can hit it, for example by clicking
  Upgrade before the client has started, the game is what gets fixed.
- No longer timeout, no sleep and no extra retry.

## Scope

**In:** the cause, written down in the Outcome, and its fix in the test or in the game.

**Out:** the other specs, and the retry setting for everything else.

## Acceptance

- [x] The Outcome names the cause, with the failing step from a first try's trace.
- [ ] `tests/build.spec.ts` passes on its first try in Chromium, Firefox and WebKit in three CI
      runs in a row.

## Outcome

There were two causes, one after the other. Both failed at the same step: the order is given, and
its row never shows in the queue (`tests/build.spec.ts:14`, `toBeVisible`).

**Until 2026-12-29, the dev server loaded its first page twice.** In the first tries of runs
51384511872 and 51345067629 the page connects twice within 0.3 seconds, and the click between the
two is lost: no order is logged. Only the first page of a dev server did this, so no player of the
deployed game met it. Commit `c51b7db` removed it. From 2026-12-24 on `tests/appearance.spec.ts`
ran first and took the failure over.

**Since builds are five times as fast (`e5ba109`), a tick could end the order before it was seen.**
The first upgrade of a mine takes one tick since then. Run 53146559845 on `main` failed on that in
Chromium, and run 52988744311 on the branch of that change in WebKit. The page kept by the first
try shows the mine at level 2 already. CI records a trace of the retry only, so the trace was taken
locally, with the click held back to the last quarter of a second of a tick: the server accepts the
order with 201 at 17:15:09.811, the tick ends at 17:15:10, and the row is never found. The game is
right there, since an order counts in whole ticks, so the test changed.

`tests/build.spec.ts` orders a laboratory now, which takes two ticks, so a whole tick always lies
between the order and its end. With the click held back like that, the old test failed 3 of 3 tries
in Chromium, and the new tests passed 18 of 18 in the three browsers.

Three CI runs in a row can only follow the merge, so that box is open. Runs 52418496988,
52418778582 and 52987072305 on `main` passed this file on the first try in all browsers, but they
ran before builds became faster.
