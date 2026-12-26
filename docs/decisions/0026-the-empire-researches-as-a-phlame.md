# 0026 — The empire researches as a Phlame of its own

Status: accepted (2026-12). Builds what [0012](./0012-empire-owns-the-log.md) announced and
[0025](./0025-one-research-queue-for-the-empire.md) decided.

## Context

ADR 0025 gives the empire one research queue, which a planet pays for. A planet already has a queue
with everything a research needs: orders that wait for the stock, estimates, echoes, cancelling, levels
and a highest level. ADR 0012 announced that the empire becomes a Phlame when technologies arrive.

## Decision

- **`Empire.research` is a Phlame** with the id of the empire. Its phelopments are the technologies and
  its stock is empty. A universe says which technologies there are (`technologies` beside the phelopments
  of a newborn planet). A universe without any has no `research`, and none in its saves.
- **An order for a technology names two entities in the log**, the empire and the planet that pays. It is
  given like any other order, by a planet. The empire sees from the type that it is a research.
- **A research waits like a building.** It is paid when it starts, as soon as the stock of its planet
  reaches, and nothing is reserved before. So a build and a research draw on the same stock, and whichever
  can be paid first goes first. If both can at the same tick, the build does.
- **One loop plays all queues of an empire.** Time moves from one event to the next, whichever queue it
  comes from. What is done by then is done first, then each planet takes from its stock, then the
  research. Asking one planet to move on moves its whole empire.
- **The forecast is the same loop**, played ahead on copies that hold the open orders only. It knows what
  the others take from the stock, because it does not estimate it.
- **`researchSlots` is a rule**, beside `queueSlots`. It starts at one: an empire researches one thing at a
  time and orders nothing behind it.
- **What an order depends on** has to stand, or wait in the same queue before it. Between the queue of a
  planet and that of the empire only what stands counts, because neither waits for the other. A laboratory
  has to stand on the planet that orders. ADR 0025 left that open, and it can still change: a replay never
  asks for dependencies.
- **What is researched stays.** There is no order to unlearn it.

## Consequences

- A save from before research moves along (ADR 0023). `Universe.adopt` leaves the technologies out of the
  comparison when the save does not name them, all of them or a new one.
- Raising `researchSlots` keeps every save. Lowering it refuses those that had more orders waiting.
- Nobody notices a laboratory that is destroyed after the order. The research goes on.
