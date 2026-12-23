---
status: landed
opened: 2026-12-23
closed: 2026-12-23
priority: P2
writable:
  - engine/src/lib/Empire.ts
  - engine/src/lib/Empire.spec.ts
  - engine/CONTEXT.md
  - src/app/save-file.ts
  - src/app/engine/services.ts
  - src/app/engine/backdated.spec.ts
  - tools/kit/session.ts
  - tools/kit/session.spec.ts
  - docs/archive/plans/backdated-order-has-one-shape.md
---

# A backdated order has one shape

## Problem

The empire on the page moves along with the clock, so an order given into the unobserved window
([ADR 0020](../../decisions/0020-timewarp-unobserved-window.md)) lies behind it.
`EmpireService.#project` then restores the loaded snapshot and plays the log again. The kit's
`rebase` does the same from the birth of the empire. Both know by themselves which part of the log
has to be played again, and neither checks how far back it may go.

`EmpireService` also keeps two `Repository` lists beside the empire that holds the same entities,
and the tick of a snapshot is worked out in two places.

## Scope

**In:**

- One engine operation for both: an earlier state of an empire plays everything since again, with
  the order in its place.
- `EmpireService` without `Repository`, without the separate loaded tick and without
  `restoreFromBackup`.
- `tickOf(snapshot)` in the engine.

**Out:**

- The rebase as gameplay: PLAN.md, persistence v2 P3b.
- What production may backdate. `Empire.enqueue` keeps refusing everything observed.

## Acceptance

- [x] `src/app/engine/backdated.spec.ts`, written against the code before this change and unchanged
      by it: the page shows a late order as if it had always been there, keeps the other orders,
      survives a re-render, and moves the frontier only with orders.
- [x] `Empire.spec.ts` "replayed with an order from before its present": the same result from any
      earlier state, and refused before the earlier state's own tick.
- [x] With the orders since the earlier state left out, both specs fail.

## Outcome

`Empire.replayedWith(entry, earlier)` returns the empire as it would stand now. The caller brings
the earlier state, and that is the whole difference between the two: the page brings the snapshot it
loaded, the kit a newborn.

It does not weaken ADR 0020. It is no way to order: the page only calls it with an entry the trusted
log has already accepted, and `enqueue` refuses the past as before. It also carries a limit neither
caller had: nothing goes back further than the earlier state.

That limit changes one thing in the sandbox. A command dated before the birth of the empire used to
be logged there and is now refused with "Cannot backdate". ADR 0020 names such orders as a fault.

`EmpireService` looks its planets up in the empire itself. An unknown id is still an error, now in
the words of `Empire.entity`.
