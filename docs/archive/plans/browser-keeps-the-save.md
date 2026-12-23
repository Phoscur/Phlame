---
status: landed
opened: 2026-12-19
closed: 2026-12-23
priority: P1
writable:
  - src/save-store.ts
  - src/save-store.spec.ts
  - src/app/save-store.browser.ts
  - src/app/save-store.browser.spec.ts
  - src/app/engine/factory.ts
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
  - docs/archive/plans/browser-keeps-the-save.md
---

# The game plays from static files, and the browser keeps the save

## Problem

Phlame needs its server to play. The server mints the session (`EngineService.generateSession`),
stores it in `data/session/`, and accepts every order: `EmpireService.queueGrade` in
`src/app/engine/services.ts` posts to `/empires/:eid/entities/:id/actions` and projects the
answer. Served from static files there is no empire to show, and every Upgrade click fails.

[ADR 0010](../../decisions/0010-static-first-deployment.md) makes the static build the 1.0 target.
The engine already runs in the browser, so only the services around it are missing.

## Decisions

- **The order path gets one seam.** `queueGrade` hands the command to an order port and projects
  the `LogEntryJSON` it answers. The server version is today's `fetch`. The browser version calls
  `Empire.enqueue` on the stored empire and saves.
- **One save shape.** The browser stores the same `SaveJSON` v2 under the same zod schema, through
  a localStorage backend of `SaveStore`.
- **The browser's clock is the clock.** ADR 0010 accepts that for single-player. A clock set back
  orders nothing below the frontier
  ([ADR 0020](../../decisions/0020-timewarp-unobserved-window.md)).
- **The mode is a build option**, not a guess at run time from a failed request.

## Scope

**In:**

- Birth, load, catch-up and save in the browser, and orders without a network.
- Logout that drops the stored save, behind the confirmation it has today.
- An e2e run against the built files from a plain static file server.

**Out:**

- Export and import: [save-leaves-and-comes-back](save-leaves-and-comes-back.md).
- Publishing: [pages-serves-the-game](../../plans/pages-serves-the-game.md).
- Offline use and a service worker: PLAN.md, Milestone 3.

## Acceptance

- [x] A spec round-trips a `SaveJSON` through the localStorage backend, and a broken one is
      refused with the schema's message.
- [x] `tests/static.spec.ts`, on the static build: a new player upgrades a mine, reloads, and
      finds the queue and the stock where the elapsed ticks put them.
- [x] The same spec fails on any request that is not for a static file.
- [x] Both order ports answer the same `LogEntryJSON` for the same command: one spec over both.
- [x] `npm run e2e` on the development server stays green.

## Outcome

`npm run build:static` (`vp build --mode static`) writes a game to `dist/static` that needs no
server, and `npm run preview:static` serves it as plain files on port 4300. Both take
`--base /Phlame/`. The served build is unchanged and carries neither the browser session nor zod.

`OrderPort` in `src/app/engine/services.ts` is the seam. `EmpireService` hands it upgrades and
cancels and projects the entry it answers. `serverOrders` is the `fetch` from before.
`BrowserSession` in `src/app/engine/session.ts` orders on the stored empire and saves it. It also
does birth, load and logout. `src/app/main.ts` picks it by the build mode and writes the markup
the server would have sent, so both games hydrate the same way.

Decided on the way:

- The browser's tick is its clock divided by the tick length, counted from the epoch. That is the
  timeline a server without a `zeit.json` starts on, so no second record has to be stored.
- The localStorage key carries the base path. GitHub Pages serves all projects of an owner from
  one origin, and a fork must not read its neighbour's save.
- A stored save is refused when it is no JSON, does not match the schema, is from another
  universe, holds no planet or cannot be caught up. It stays stored, orders fail, and the page
  shows the hint towards Logout. Logout drops it and reloads into a new game.
- The browser does not verify a save by replaying it on load, like the server in production.

What went wrong: the first save the browser wrote lost a finished upgrade. `EngineFactory` gave
the loaded snapshot's `consequences` to the live entity, which appends to them, so an empire
built twice from one snapshot skipped the build. The served game had the same fault when a
backdated order rebuilt the empire. The array is copied now, which added
`src/app/engine/factory.ts` to `writable`. The hint also vanished when the player switched the
language, in both games; it stays now.

A review then opened the game in two tabs and found three faults:

- **Two orders in the same moment lost one.** Both tabs read the save before either wrote it. Now
  every read-change-write runs under one Web Lock named by the save's key.
- **Logout deleted an empire the player had not seen.** Now it drops only the exact save the page
  shows. If another tab changed or replaced it, nothing is deleted and the page loads again.
- **A tab showed a wrong queue after another one ordered.** Now every tab takes in the orders the
  others gave, the way it takes in its own, and nothing is loaded again. Only when another tab
  began or imported another game does the page load that one.

Web Locks exist only on secure origins: https and localhost. Elsewhere, as on a plain http address
in the home network, a page only waits for itself. Two tabs that order within the same moment can
still lose an order there; the page then loads again and shows what was kept. Refusing to play there would cost
more than it saves.

Proven by:

- `src/app/save-store.browser.spec.ts`: the round trip and the refusals.
- `src/app/engine/session.spec.ts`: both ports against the real actions route, `BrowserSession`,
  and two tabs on one save. The server there keeps its files in memory, because a stalled disk on
  the CI runner once timed the test out.
- `tests/static.spec.ts` on the build under `/Phlame/`, with two real tabs for the lost order, the
  stale logout and the catch-up. With the browser port taken out, it fails and names the POST.

`playwright.config.ts` builds and serves the static game itself, so the workflow did not change.

For the next slices:

- [pages-serves-the-game](../../plans/pages-serves-the-game.md) wants the catalog beside the game.
  The build has only `index.html` as its entry, so that ticket needs `vite.config.ts` in its
  `writable`.
- [save-leaves-and-comes-back](save-leaves-and-comes-back.md) owns `i18n.ts`. The hint
  still says the session "was not found on the server", which is wrong in the static game.
- `tests/timewarp.spec.ts` can fail when a real tick passes between the page load and the order:
  the slider moves its floor only with the next tick. Seen once locally, green on the next run.
