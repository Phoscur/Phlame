---
status: blocked
opened: 2026-12-19
priority: P1
blocked-by:
  - static-build-finds-its-entry
  - save-store-behind-one-interface
writable:
  - src/save-store.ts
  - src/save-store.spec.ts
  - src/app/save-store.browser.ts
  - src/app/save-store.browser.spec.ts
  - src/app/engine/services.ts
  - src/app/engine/session.ts
  - src/app/engine/session.spec.ts
  - src/app/main.ts
  - src/app/app.element.tsx
  - src/app/session.element.tsx
  - src/engine.server.ts
  - vite.config.ts
  - playwright.config.ts
  - package.json
  - tests/static.spec.ts
  - .github/workflows/playwright.yml
  - CONTEXT.md
  - PLAN.md
  - docs/plans/browser-keeps-the-save.md
---

# The game plays from static files, and the browser keeps the save

## Problem

Phlame needs its server to play. The server mints the session (`EngineService.generateSession`),
stores it in `data/session/`, and accepts every order: `EmpireService.queueGrade` in
`src/app/engine/services.ts` posts to `/empires/:eid/entities/:id/actions` and projects the
answer. Served from static files there is no empire to show, and every Upgrade click fails.

[ADR 0010](../decisions/0010-static-first-deployment.md) makes the static build the 1.0 target.
The engine already runs in the browser, so only the services around it are missing.

## Decisions

- **The order path gets one seam.** `queueGrade` hands the command to an order port and projects
  the `LogEntryJSON` it answers. The server version is today's `fetch`. The browser version calls
  `Empire.enqueue` on the stored empire and saves.
- **One save shape.** The browser stores the same `SaveJSON` v2 under the same zod schema, through
  a localStorage backend of `SaveStore`.
- **The browser's clock is the clock.** ADR 0010 accepts that for single-player. A clock set back
  orders nothing below the frontier
  ([ADR 0020](../decisions/0020-timewarp-unobserved-window.md)).
- **The mode is a build option**, not a guess at run time from a failed request.

## Scope

**In:**

- Birth, load, catch-up and save in the browser, and orders without a network.
- Logout that drops the stored save, behind the confirmation it has today.
- An e2e run against the built files from a plain static file server.

**Out:**

- Export and import: [save-leaves-and-comes-back](save-leaves-and-comes-back.md).
- Publishing: [pages-serves-the-game](pages-serves-the-game.md).
- Offline use and a service worker: PLAN.md, Milestone 3.

## Acceptance

- [ ] A spec round-trips a `SaveJSON` through the localStorage backend, and a broken one is
      refused with the schema's message.
- [ ] `tests/static.spec.ts`, on the static build: a new player upgrades a mine, reloads, and
      finds the queue and the stock where the elapsed ticks put them.
- [ ] The same spec fails on any request that is not for a static file.
- [ ] Both order ports answer the same `LogEntryJSON` for the same command: one spec over both.
- [ ] `npm run e2e` on the development server stays green.

## Outcome
