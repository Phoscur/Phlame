---
status: landed
opened: 2026-12-22
priority: P2
writable:
  - compose.test.yml
  - compose.test.dev.yml
  - compose.catalog.yml
  - package.json
  - vite.config.ts
  - CONTRIBUTING.md
  - docs/styleguide.md
  - PLAN.md
  - src/app/catalog.tsx
  - .github/workflows/catalog.yml
  - docs/plans/catalog-reloads-in-a-container.md
  - docs/archive/plans/catalog-reloads-in-a-container.md
---

# The catalog reloads live from a container

## Problem

[The catalog](components-show-in-a-catalog.md) shows every element in every
state, and it is the base for a restyle. A restyle is many small edits to one look, and each one
wants to be seen at once. Today that means a local `npm start` with every dependency installed on
the machine. The containers in `compose.test.yml` run the same dev server, but publish no port
and do not reload on an edit.

## Decisions

- **One command starts it**, and it serves the catalog with hot module replacement: an edit to a
  component or to `styles.css` shows in the open page without a reload.
- **The port is the caller's.** It is read from the environment and falls back to a default, so
  two checkouts, or a port another service holds, never collide.
- **The source is mounted, not baked**, as the dev overlay in `compose.test.dev.yml` already does.
  The container writes nothing back into the checkout.

## Scope

**In:**

- A compose service (or a profile of the existing one) that publishes the dev server on the
  chosen port with HMR working through the published port.
- A `package.json` script that starts it, and a line in CONTRIBUTING.md and `docs/styleguide.md`.

**Out:**

- Publishing the catalog with the game: [pages-serves-the-game](../../plans/pages-serves-the-game.md).
- The restyle itself.

## Acceptance

- [ ] One command starts the container, and `/catalog.html` answers 200 on the port given in the
      environment, and on the default port without it.
- [ ] Live: an edit to a catalog entry shows in an open browser without a reload. A person checks
      it once.
- [ ] `npm run e2e` still passes on the development server.

## Outcome

`npm run catalog:up` builds `Dockerfile.test` and serves the catalog at
`http://localhost:4210/catalog.html`. `PHLAME_CATALOG_PORT` chooses another port, on loopback only.
The port is part of the compose project name, so two checkouts on two ports are two stacks.

- `compose.catalog.yml` mounts `src`, `engine/src` and `public` read-only. The image keeps its own
  `node_modules`. Everything else is baked, and the command rebuilds the image on each start.
- The container polls for edits, because file events do not cross a mount from Windows or macOS.
  Vite's watcher reads that from the container's environment, so `npm start` is unchanged.
- Vite's cache lies in `src/app` by default, which is read-only here. `vite.config.ts` takes
  another place from `PHLAME_VITE_CACHE`.

The ticket was widened by two files. `.github/workflows/catalog.yml` is where the container is
proven: it starts it on both ports and edits the checkout under an open Chrome.
`src/app/catalog.tsx` had to accept hot updates; without that, Vite reloaded the page on every edit
but one to `styles.css`. Now an edited entry redraws in place and keeps the picked component and
the preview width.

An edit to an element, or to anything an element imports, still reloads the page by itself: the
browser cannot define a custom element twice. The decision above therefore holds for the entries
and `styles.css`, not for the components.

Open: the Live box. A person ticks it off once, best on Windows or macOS, since CI runs on Linux.
