---
status: landed
opened: 2026-12-19
priority: P2
writable:
  - engine/src/lib/Action.ts
  - engine/src/lib/Empire.ts
  - engine/src/lib/Empire.spec.ts
  - engine/src/lib/EmpireLog.ts
  - engine/src/lib/Phlame.ts
  - engine/src/lib/Phlame.spec.ts
  - src/actions.ts
  - src/actions.spec.ts
  - src/app/app.element.tsx
  - src/app/engine/services.ts
  - src/app/engine/replay.spec.ts
  - tests/build.spec.ts
  - tools/kit/session.ts
  - tools/kit/session.spec.ts
  - docs/decisions/0018-actions-and-consequences.md
  - PLAN.md
  - docs/plans/cancel-is-a-log-entry.md
  - docs/archive/plans/cancel-is-a-log-entry.md
---

# A cancelled build stays cancelled after a reload

## Problem

Cancelling only happens in the browser. `#handleCancel` in `src/app/app.element.tsx` calls
`EmpireService.cancelGrade`, which takes the action out of the client's planet and tells nobody
(`TODO cancel must reach the server too`). The empire log still holds the order. After a reload
the cancelled build is back in the queue, and its resources get spent.

PLAN.md notes the same gap twice: under action sync v1, and as a prerequisite of persistence
v2 P3b.

## Decisions

- **A cancel is a command in the empire log**, ordered by `(tick, seq)` like every other
  ([ADR 0012](../../decisions/0012-empire-owns-the-log.md)). It names the action it cancels. No log
  row is ever removed.
- **Only a waiting build can be cancelled.** A started one is refused, as `cancel` does today.
  Refunds stay with Milestone 2.

## Scope

**In:**

- The log entry, its replay, the route that accepts it, and the client awaiting the answer the
  way `queueGrade` does.
- The kit's `cancel` going through the same entry, so the console and the MCP agree with the app.

**Out:**

- Refunds for started builds: PLAN.md, Milestone 2.
- The rebase as gameplay: persistence v2 P3b.

## Acceptance

- [x] `replay.spec.ts`: order, cancel, then replay from genesis gives the live state for any tick
      split.
- [x] `actions.spec.ts`: cancelling a started or unknown action is refused, and the log is
      unchanged.
- [x] `tests/build.spec.ts`: queue two upgrades, cancel the second, reload, and the second is
      still gone.
- [x] `npm run tsc && npm run lint`, `npm test` and `npm run e2e` are green.

## Outcome

A cancel is now a `cancel` command in the empire log, `payload: { action }`. `Empire.cancel`
appends it; replay projects it again. `Phlame.cancel` no longer drops the action. It closes it
with a terminal `cancelled` echo under `${actionId}:completed`, the way an unknown target is
`voided`, so the command list stays append-only (ADR 0018 notes this). A started or unknown
action throws before the entry is appended, so the log stays as it was.

The actions route takes `{ type: 'cancel', payload: { action } }` beside `update`. It answers
201 with the entry, or 409 on a refusal. `EmpireService.cancelGrade` awaits that answer and
projects it the way `queueGrade` does. The kit's `cancel` goes through `Empire.cancel` and
still returns `false` for an action that is not queued.

Verified locally: `Empire.spec.ts` and `Phlame.spec.ts` in the engine, `replay.spec.ts`,
`actions.spec.ts` and `session.spec.ts` at the root, `npm run tsc`, the engine's tsc and lint.
The e2e flow and the full suite ran in CI only, green on #112.

What went wrong: the first replay spec cancelled at tick 7, when the second build had already
started, and was refused. Cancelling at tick 2 fixed it.

Left: refunds for started builds (Milestone 2), and the rebase as gameplay (persistence v2 P3b),
whose prerequisite this was. `save-leaves-and-comes-back` dropped this ticket from its
`blocked-by` and still waits for `browser-keeps-the-save`.
