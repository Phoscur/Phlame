---
status: open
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

- [ ] The Outcome names the cause, with the failing step from a first try's trace.
- [ ] `tests/build.spec.ts` passes on its first try in Chromium, Firefox and WebKit in three CI
      runs in a row.

## Outcome
