---
status: open
opened: 2026-12-23
priority: P2
writable:
  - engine/src/lib/Universe.ts
  - engine/src/lib/Universe.spec.ts
  - engine/src/lib/EmpireLog.ts
  - src/app/engine/universe.ts
  - src/app/engine/stored-save.spec.ts
  - docs/decisions/0021-engine-knows-the-universe.md
  - docs/glossary.md
  - PLAN.md
  - docs/plans/start-is-part-of-the-universe.md
---

# What a planet starts with is part of its universe

## Problem

The Phingerprint covers the Phormulae and leaves out what a newborn planet starts with, its stock
and its phelopments ([ADR 0021](../decisions/0021-engine-knows-the-universe.md)). Change the
starting stock and `Universe.owns` still says yes to every older save. The replay then starts from
other amounts, and `prove` fails without a reason a player could understand.

Nobody has changed the starting stock since saves can be proven. The first balancing round will.

## Decisions

- To settle first, in ADR 0021: does the start belong in the **genesis** of each save, or in the
  **Phingerprint**? In the genesis, older saves stay playable after a change, but a save can then
  claim any start, so `prove` has to compare it with what the universe allows. In the Phingerprint,
  a changed start is a new universe, as any changed rule is.
- Saves made before this change must stay provable. The game is public since 2026-12-23.

## Scope

**In:** the decision, its implementation, and a spec that changes the starting stock.

**Out:** other starting stocks to choose from, and changing today's amounts.

## Acceptance

- [ ] A spec changes the starting stock and shows what happens to an older save: it is still
      proven, or refused as from another universe. Never a replay mismatch.
- [ ] A save stored before this change loads and is proven.
- [ ] ADR 0021 records the decision.

## Outcome
