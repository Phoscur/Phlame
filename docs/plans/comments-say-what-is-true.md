---
status: open
opened: 2026-12-23
priority: P3
writable:
  - engine/src/lib/Economy.ts
  - engine/src/lib/Economy.spec.ts
  - engine/src/lib/Phlame.spec.ts
  - src/app/engine/economy.spec.ts
  - src/app/app.element.tsx
  - src/server.ts
  - PLAN.md
  - docs/plans/comments-say-what-is-true.md
---

# Comments that no longer hold are gone

## Problem

A read of the comments on 2026-12-23 found notes that the code has overtaken:

- `src/server.ts` still plans to "persist sessions" (they are saved since the save store), and
  `/sum` has two TODOs to save, followed by the reason not to.
- `Economy.ts` asks whether to remove `name` as unused. It is used three times in the same file.
  `recalculationStrategy` carries a commented-out early return that changes nothing: when nothing is
  missing, no phelopment is halted anyway.
- `Economy.spec.ts` in the engine and `economy.spec.ts` in the app hold the same list of ten
  future phelopments. Nobody looks for plans there, let alone in two places.
- `Phlame.spec.ts` prints four production tables into every test run and has a commented-out
  assertion about `recent`.
- `app.element.tsx` defends `environment` as needed for testing. The app itself reads it.

## Scope

**In:** delete what is wrong or dead. Move the list of phelopments to PLAN.md once, leaving out
what PLAN.md has already. Turn a planned test into an `it.todo`. Settle the assertion about
`recent`: make it hold, or delete it.

**Out:** any change of behaviour, comments that are true, and a rule or a check that counts
comments.

## Acceptance

- [ ] The five points above are settled, and each item of the phelopment list is in PLAN.md or
      named in the Outcome as dropped.
- [ ] The engine's tests print no production table.
- [ ] No spec changes its expectations, except the one about `recent`.

## Outcome
