---
status: landed
opened: 2026-12-23
closed: 2026-12-23
priority: P2
writable:
  - engine/src/index.ts
  - engine/src/lib/Order.ts
  - engine/src/lib/Order.spec.ts
  - engine/src/lib/Empire.ts
  - engine/src/lib/Phlame.ts
  - engine/CONTEXT.md
  - src/actions.ts
  - src/actions.spec.ts
  - src/app/engine/services.ts
  - src/app/engine/session.ts
  - src/app/engine/session.spec.ts
  - docs/archive/plans/empire-takes-orders.md
---

# The empire takes orders itself

## Problem

`src/actions.ts` and `BrowserSession.#order` both clamp an order to their clock and then choose
between building and cancelling. The rule is one and stands twice. The route also tells a refusal
from a fault by searching the message for 'Queue is full', 'Cannot backdate' or 'Cannot cancel', so
rewording a message would turn a 409 into a 500.

## Scope

**In:**

- `Empire.order(planetId, command, now)` and the `OrderCommand` type in the engine.
- A class for each refusal, and the route answering 409 by class.

**Out:**

- Status codes, messages and the request schema: they stay as they are.
- The kit's `grade`, which may order below the frontier (ADR 0020).

## Acceptance

- [x] `engine/src/lib/Order.spec.ts`: both commands, the clamp, each refusal by class and with its
      old message, and a broken order that is no refusal.
- [x] `src/app/engine/session.spec.ts` "both order ports" is unchanged and green: server and
      browser answer the same entries and refuse the same orders.
- [x] `src/actions.spec.ts` still sees 201, 400, 404 and 409 for the same requests.

## Outcome

`Empire.order` clamps and chooses. The route and the browser session only say what now is.
`QueueFull`, `TickObserved` and `NotCancellable` extend `OrderRefused`, in
`engine/src/lib/Order.ts`.

The refusals keep the plain name `Error` on purpose: the browser puts a caught error into texts of
its own, and those should read as before.

`actions.spec.ts` used a hand-made object as its empire. It now spies on a real one, because the
clamp it checks happens inside the empire.

The type of an order in the engine does not know which phelopments the game has. An unknown one is
taken and then voided by the replay, as before.
