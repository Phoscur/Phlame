---
status: open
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
  - docs/plans/catalog-reloads-in-a-container.md
---

# The catalog reloads live from a container

## Problem

[The catalog](../archive/plans/components-show-in-a-catalog.md) shows every element in every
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

- Publishing the catalog with the game: [pages-serves-the-game](pages-serves-the-game.md).
- The restyle itself.

## Acceptance

- [ ] One command starts the container, and `/catalog.html` answers 200 on the port given in the
      environment, and on the default port without it.
- [ ] Live: an edit to a catalog entry shows in an open browser without a reload. A person checks
      it once.
- [ ] `npm run e2e` still passes on the development server.

## Outcome
