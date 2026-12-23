---
status: landed
opened: 2026-12-23
closed: 2026-12-23
priority: P2
writable:
  - engine/src/lib/Action.ts
  - engine/src/lib/Economy.ts
  - engine/src/lib/Economy.spec.ts
  - engine/src/lib/Order.ts
  - engine/src/lib/Phelopment.spec.ts
  - engine/src/lib/Phlame.ts
  - engine/src/lib/Phlame.spec.ts
  - engine/CONTEXT.md
  - src/app/planet.element.tsx
  - src/app/engine/services.ts
  - tools/console/main.ts
  - tools/kit/session.ts
  - tools/kit/session.spec.ts
  - tools/kit/strategies.ts
  - docs/archive/plans/one-quote-for-a-grade.md
  - PLAN.md
---

# One quote for a grade

## Problem

What a grade costs, how long it builds and how long it waits for its cost are three calls, and each
caller first chooses between up and down. `Phlame.queue`, `Phlame.update`,
`EmpireService.queueGrade` and the kit's `GameSession.grade` all spell that out. `queueGrade` even
calculates two numbers nobody reads. The kit finds out whether a build runs by putting the id of its
echo together by hand.

## Scope

**In:**

- `Economy.quote(type, grade)` with cost, duration and wait, and the planet passing it on.
- `Phlame.startOf(actionId)` for the kit.
- `queueGrade` without its estimate.

**Out:**

- The numbers themselves. No rule changes.
- Refunds for started builds: PLAN.md, Milestone 2.

## Acceptance

- [x] `Economy.spec.ts` "quoting a grade": up, down, waiting forever, not waiting, unknown type.
- [x] `Phlame.spec.ts`: a planet quotes a grade and tells when a build started.
- [x] `stored-save.spec.ts` and `replay.spec.ts` are unchanged and green, so every build still costs
      and takes the same.
- [x] `long-history.spec.ts` still replays a thousand builds in about a second.

## Outcome

`Economy.quote` answers all three, `Economy.graded` applies the grade, and nobody else chooses
between up and down. `wait` is worked out only when it is read: `Phlame.update` asks for a quote on
every step, and a running build needs no wait. The cost of a step is now calculated once, where it
was twice before.

`upgradeTime` and `downgradeTime` are gone, their value is `quote(…).duration`. `upgradeCost` and
`downgradeCost` stay, the quote is made of them.

The app's only caller of `queueGrade` ignored what came back. `at` and `duration` are gone from it,
and with them the copy of the planet's economy it made for every order. The check for an unknown
phelopment stays, before anything is sent.

The kit asked a rebuilt copy of the economy, because a planet did not show its phelopments. Now it
asks the planet.
