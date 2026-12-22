---
status: landed
opened: 2026-12-19
priority: P1
writable:
  - src/app/catalog.html
  - src/app/catalog.tsx
  - src/app/catalog.registry.tsx
  - src/app/catalog.registry.spec.ts
  - src/app/app.element.tsx
  - src/app/app.element.spec.ts
  - src/app/main.ts
  - src/app/elements.ts
  - src/server.ts
  - vite.config.ts
  - tests/catalog.spec.ts
  - docs/styleguide.md
  - CONTEXT.md
  - PLAN.md
  - docs/plans/components-show-in-a-catalog.md
  - docs/archive/plans/components-show-in-a-catalog.md
---

# Every component shows in a catalog, state by state

## Problem

Phlame's look can only be judged by playing. `src/app/main.ts` defines sixteen custom elements,
and most of their states need time or luck to see: a queue waiting for resources, a planet short
of energy, an amount in the billions, a lost session.

The only thing like a catalog is in the game itself. `App` in `src/app/app.element.tsx` ends in
an `app-htmx-playground` block, so every player sees a row of eight bare icons and a button that
calls `/sum`.

A restyle needs one page that shows every component in every state, so that a new look can be
judged before it reaches the game.

## Decisions

- **The catalog is a page of its own**, `catalog.html` in the Vite root, served in development at
  `/catalog.html`. It starts no engine session and calls no route.
- **One registry names what is shown.** An entry holds the tag, a title and its states. A state
  is a name and the JSX that draws it from a fixture, through the component functions the game
  itself uses (`planetToJSX`, `resourcesToJSX`), never a copy of their markup.
- **A spec keeps the registry complete.** The element definitions move from `main.ts` into
  `src/app/elements.ts` as a list both the game and the spec read. A defined tag that is neither
  in the registry nor on a short list of context elements without a face (`debug-ctx`,
  `zeit-ctx`, `game-ctx`, `empire-ctx`, `ph-ctx`) turns the spec red.
- **No Storybook and no new dependency** ([ADR 0001](../../decisions/0001-no-frontend-framework-no-react-just-hono-jsx.md)).

## Scope

**In:**

- The page, the registry and its spec, with a picker and preview widths of 390, 1280 and 2560 px.
- States for the planet panel (fresh, queue building, queue waiting for resources, level 0,
  energy deficit), the resource pills (zero, thousands, billions), the icons, the colour tokens
  from `styles.css`, the modal and both dropdowns.
- The icon row and the `/sum` button leave the game page. The icons move into the catalog.

**Out:**

- Any new look. The catalog shows today's, and the restyle is judged against it.
- The tick slider's visibility: persistence v2 P0b in [PLAN.md](../../../PLAN.md).
- A light theme: PLAN.md, Milestone 3.

## Acceptance

- [x] A spec goes red when an element is defined and has no registry entry, shown once with a
      planted tag.
- [x] `tests/catalog.spec.ts` opens the page, finds every registry entry by its title, and writes
      one screenshot per preview width into `screenshots/`.
- [x] The same spec fails on any request from the catalog to `/empires` or `/sum`.
- [x] The game page holds no `.app-htmx-playground`: a case in `app.element.spec.ts`.
- [x] `docs/styleguide.md` names the catalog as the place to look before adding a variant.
- [ ] `npm run tsc && npm run lint`, `npm test` and `npm run e2e` are green.

## Outcome

`/catalog.html` shows 13 entries: 11 elements with a face, the icons and the colour tokens.
Each state draws through the game's own functions from real engine fixtures. The element list
moved from `main.ts` into `src/app/elements.ts`, and `catalog.registry.spec.ts` checks it
against the registry. Planting `ph-planted` in `elements.ts` turned the spec red; the plant
was then removed. The icon row and the `/sum` button left `App`. The `/sum` route stays,
because Playwright's web server probes it for readiness.

The catalog defines every element except the five contexts and `ph-resources`. Those bind to a
running game: `ph-resources` would overwrite the fixture amounts with the default planet's.
The game page entry therefore renders `App` without a running clock.

`ModalElement` throws when `open` is set before it is connected. The open-modal state sets
`open` after the render, through `data-catalog-open`. The guard belongs in
`modal.element.tsx`, which this ticket could not touch.

Verified locally: the touched unit specs, `npm run tsc`, `npm run lint`, `npm run build`, and
`tests/catalog.spec.ts` in Chromium. The full unit suite and e2e on three browsers run in CI.
Not done: the catalog is not yet a production build entry. That is
[pages-serves-the-game](../../plans/pages-serves-the-game.md), which no longer waits on this ticket.
