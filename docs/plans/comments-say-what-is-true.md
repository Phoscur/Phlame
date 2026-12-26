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
  - docs/plans/comments-say-what-is-true.md
---

# Comments that no longer hold are gone

## Problem

A read of the comments on 2026-12-23 found notes that the code has overtaken:

- `Economy.ts` asks whether to remove `name` as unused. It is used three times in the same file.
  `recalculationStrategy` carries a commented-out early return that changes nothing: when nothing is
  missing, no phelopment is halted anyway.
- `Phlame.spec.ts` prints four production tables into every test run and has a commented-out
  assertion about `recent`.
- `app.element.tsx` defends `environment` as needed for testing. The app itself reads it.

## Scope

**In:** delete what is wrong or dead. Turn a planned test into an `it.todo`. Settle the assertion about
`recent`: make it hold, or delete it.

**Out:** any change of behaviour, comments that are true, and a rule or a check that counts
comments.

## Acceptance

- [ ] The three points above are settled.
- [ ] The engine's tests print no production table.
- [ ] No spec changes its expectations, except the one about `recent`.

## Outcome
