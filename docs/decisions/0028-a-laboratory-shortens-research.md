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
- **A laboratory that is done while a research runs counts for it from its start.** The research may be done
  with it, at the same tick and not before. The other answer, a time that is fixed at the start, would
  need a field in every save.

## Consequences

- Extending the laboratory competes with everything else that a planet could build.
- A save from before is refused once it has started a research (ADR 0023): the research would be done at
  another tick. [0032](./0032-the-numbers-of-the-original.md) comes with it and refuses the others too.
- One queue for the empire stays. Several laboratories may join later, by a technology.
