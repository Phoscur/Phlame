# 0027 — What builds faster is a rule

Status: accepted (2026-12)

## Context

A building takes the time that follows from its price. Two buildings are to shorten it: the robotics
factory first, the nanite factory much later. The engine had no way to say that a phelopment changes
anything but resources.

## Decision

- **`buildSpeed` is a rule** in the Phormulae: a Phormula per type of phelopment that says how many times
  as fast a planet builds at its level. Several of them multiply.
- **Robotics: 1 + level.** Level 1 halves the time, level 9 leaves a tenth.
- **Nanites: 2 to the power of their level.** Each level halves the time that is left. They need robotics
  and the computer technology at level 10, and two million metal to begin with.
- **A planet builds as fast as its own factories allow.** They do not help another planet.
- **A research is not faster for it.** It belongs to the empire, whose queue knows no factory. A
  higher laboratory shortens it (ADR 0028).
- **Which part of a price takes time is a rule**, `untimedToBuild`, one switch for each resource. Research has
  its own (ADR 0028). In the game metal and crystal take time and liquid takes none, as in the original
  (2026-12-31). All of it is paid.
- **The shortest time stays** what `minBuildTime` says.
- **A build keeps its time.** A factory takes its place in the queue like any building, so its next level
  can only stand once no other build runs.
- Two new kinds of Phormula say it as data: `linear` and `power`.

## Consequences

- A save from before moves along (ADR 0023): without a factory everything takes as long as it did.
- The time of an order that waits is worked out with the levels that stand when it starts, so an order
  behind a factory is shown as fast as it will be.
- Changing one of these numbers later makes old saves lead elsewhere, like changing a price.
