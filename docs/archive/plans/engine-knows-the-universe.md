---
status: landed
opened: 2026-12-23
closed: 2026-12-23
priority: P2
writable:
  - engine/src/index.ts
  - engine/src/lib/Universe.ts
  - engine/src/lib/Universe.spec.ts
  - engine/CONTEXT.md
  - src/actions.spec.ts
  - src/data.server.spec.ts
  - src/engine.server.ts
  - src/save-store.spec.ts
  - src/app/catalog.registry.tsx
  - src/app/save-file.ts
  - src/app/save-file.spec.ts
  - src/app/save-store.browser.spec.ts
  - src/app/engine/**
  - tools/kit/session.ts
  - tools/kit/strategies.ts
  - docs/decisions/0021-engine-knows-the-universe.md
  - docs/decisions/README.md
  - docs/glossary.md
  - docs/archive/plans/engine-knows-the-universe.md
  - CONTEXT.md
  - PLAN.md
---

# The engine knows the universe

## Problem

Server, browser and kit each decide on their own how a genesis is made, what a save consists of,
whether it belongs to the current rules and whether its snapshot is the replay of its log. The
Phingerprint is compared in `services.ts`, `session.ts`, `save-file.ts`, `engine.server.ts` and
`tools/kit/session.ts`. The save literal and the replay check exist three times each.

## Scope

**In:**

- A `Universe` in the engine: genesis, birth, save, ownership and proof.
- The app creates its universe and passes its resources and phelopments in.
- A stored save from before this change as a fixture that every later version has to load.

**Out:**

- The rules for orders: `empire-takes-orders`, the next slice.
- Any change to the save format, the Phingerprint or the error a player sees.

## Acceptance

- [x] `engine/src/lib/Universe.spec.ts` covers all five, foreign universes included.
- [x] `src/app/engine/stored-save.spec.ts`: a save written by the code before this change loads, is
      proven and serializes again byte for byte in the browser, on the server and in the kit.
- [x] `phormulae.phingerprint` is compared nowhere outside the engine.

## Outcome

`engine/src/lib/Universe.ts` does what the three programs did, and
[ADR 0021](../../decisions/0021-engine-knows-the-universe.md) says why it may.
`src/app/engine/universe.ts` creates the game's universe. `genesisFor`, `fromGenesis`,
`emptyPlanet` and `emptyEconomy` are gone from `services.ts`. `emptyEmpire` moved to `universe.ts`.

The strategy search creates a second universe for its faster rules, so it no longer builds planets
by hand.

The Phingerprint is now hashed once per universe instead of on every comparison.

The proof now replays to the snapshot's own tick. A review found that this hid an order from the
future, which the kit refused only after the empire had moved on. The kit refuses it at once now.

For the next slices: the starting stock is not part of the Phingerprint. Changing it would break
the replay of every stored save, and the message would not say why.
