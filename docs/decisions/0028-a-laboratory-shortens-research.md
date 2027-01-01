# 0028 — A laboratory shortens research

Status: accepted (2026-12). Answers what [0025](./0025-one-research-queue-for-the-empire.md) left open.

## Context

A research took the time of a building of the same price, whatever the level of the laboratory. After the
level that a technology asks for, there was no reason to extend one.

## Decision

- **The time of a research is a rule of its own**, `researchTime` in the Phormulae, with the numbers of the
  original: metal and crystal, divided by 1000 times (1 + the level of the laboratory), in hours. An hour of
  the original is 60 ticks here, as for buildings.
- **Liquid is paid, but takes no time**, also as in the original.
- **The laboratory of the planet that pays counts**, and no factory does (ADR 0027).
- **A research stands still while the laboratory of the planet that pays changes its level**, up or down.
  One that runs goes on afterwards and loses nothing, one that waits is not paid for until then. It is a
  rule that a universe opts into, `researchTime.interruptedBy`, and the game does. The original refuses the
  order for either while the other runs. With a queue that would hold up every building behind the
  laboratory, for as long as a research takes.
- **The player has to ask for that.** At first neither order is taken while the other is open on the same
  planet, as in the original. A switch in the menu, off until it is pressed, lets both through. Nothing is
  held up in the queue, because the order is refused and does not wait.
- **The switch belongs to the browser, not to the save.** An order that may interrupt says so (`interrupts`),
  and the log does not keep it: what is logged was let through, and replays as it was played. So the switch
  changes no Phingerprint and moves no save. A save that moves to other rules, the sandbox and the strategy
  search may always interrupt.
- **The new level counts for a research from its start.** The other answer, a time that is fixed at the
  start, would need a field in every save. How long a research stood still needs none: the log of
  consequences says when the laboratory was begun and done.
- **A laboratory on another planet interrupts nothing**, also when it helps through the network (ADR 0031).

## Consequences

- Extending the laboratory competes with everything else that a planet could build, and with research.
- With several planets, one can research while the laboratory of another is extended.
- A save from before is refused once it has started a research (ADR 0023): the research would be done at
  another tick. [0032](./0032-the-numbers-of-the-original.md) comes with it and refuses the others too.
- One queue for the empire stays. Several laboratories may join later, by a technology.
