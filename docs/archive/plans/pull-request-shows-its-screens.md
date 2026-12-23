---
status: landed
opened: 2026-12-22
closed: 2026-12-23
priority: P2
writable:
  - .github/workflows/playwright.yml
  - tests/screenshot.spec.ts
  - playwright.config.ts
  - CONTRIBUTING.md
  - PLAN.md
  - docs/plans/pull-request-shows-its-screens.md
  - docs/archive/plans/pull-request-shows-its-screens.md
---

# Every pull request shows its screens

## Problem

CI proves a pull request with unit tests and e2e, but nobody sees the game it produces. To judge
whether a change looks right, a reviewer has to check the branch out and start a server.
CONTRIBUTING.md asks for a **Look here** section with a screenshot, and today the author has to
make that picture by hand. `tests/screenshot.spec.ts` takes one full-page screenshot of the home
screen, and only inside the local container setup.

## Decisions

- **CI takes the pictures.** The e2e job captures a fixed set of screens on every pull request:
  the game page, the catalog, and the catalog's open modal. Chromium only, one size.
- **They travel as an artifact** named `screens`, and the job summary links it, so a reviewer
  reaches the pictures from the pull request in two clicks.
- Comparing pictures between runs (visual regression) is a later step and not this ticket.

## Scope

**In:** the capture in `tests/screenshot.spec.ts`, the artifact upload and the summary line in
`.github/workflows/playwright.yml`, and a line in CONTRIBUTING.md saying where the pictures
are.

**Out:**

- A playable preview per pull request: it needs the game served from static hosting,
  [pages-serves-the-game](../../plans/pages-serves-the-game.md), and becomes its own ticket after that.
- Visual regression.

## Acceptance

- [x] On this ticket's own pull request, the `screens` artifact holds the game page, the catalog
      and the open modal as PNG files, and the e2e job summary links it.
- [x] The required check "e2e (playwright)" keeps its name and stays green.
- [ ] Live: the person reviewing this ticket's pull request opens the pictures from the pull
      request page and finds each screen readable.

## Outcome

Landed in #119. Every "Playwright Tests" run uploads `home.png`, `catalog.png` and `modal.png` as the
artifact `screens`, kept for 30 days, and its job summary links the download. Chromium takes them
from a 1280×720 window; the first two are full-page. Before this, all three browsers wrote
`home.png` over each other. The upload needs no secret and no write permission, so it should work
for forks too; no fork has tried it yet.

The game page is captured once the tick slider shows a number, which only happens after the
client has started, so the picture is never the bare server render. The upload step also runs when
a test fails, and fails itself if no picture was written.

The first pictures already show something: the tick number and the PlayPause button under the
slider are dark on dark and barely visible. That is the tick slider's visibility, persistence v2 P0b in
[PLAN.md](../../../PLAN.md).

Seen on the way, not touched: `tests/build.spec.ts` fails its first try in Chromium and passes on
the retry in each of the nine latest runs checked, `main` included.
