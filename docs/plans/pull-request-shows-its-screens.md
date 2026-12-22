---
status: open
opened: 2026-12-22
priority: P2
writable:
  - .github/workflows/playwright.yml
  - tests/screenshot.spec.ts
  - playwright.config.ts
  - CONTRIBUTING.md
  - docs/plans/pull-request-shows-its-screens.md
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
  [pages-serves-the-game](pages-serves-the-game.md), and becomes its own ticket after that.
- Visual regression.

## Acceptance

- [ ] On this ticket's own pull request, the `screens` artifact holds the game page, the catalog
      and the open modal as PNG files, and the e2e job summary links it.
- [ ] The required check "e2e (playwright)" keeps its name and stays green.
- [ ] Live: the person reviewing this ticket's pull request opens the pictures from the pull
      request page and finds each screen readable.

## Outcome
