# 0034 — A colony is founded by command

Status: accepted (2026-12), amended by [0037](0037-every-planet-starts-as-in-the-original.md): the first planet starts
with as little

## Context

An empire can hold several planets, but nothing in the game led to a second one. In the original a colony ship
flies there. Ships are still to come, and so are the transports that would make them useful. A player should be
able to settle before that.

## Decision

- **A technology makes room.** Astrophysics decides how many planets an empire may have, by the original's steps: a
  second planet at level 1, a third at level 3, and one more with every second level after that. Whoever does not
  research it keeps playing on one planet.
- **`colonize` is a command in the log.** It names the planet that pays and the id of the new one. The planet stands at
  once, without a queue and without a flight.
- **It costs what a colony ship costs in the original**: 10,000 metal, 20,000 crystal and 10,000 liquid. Unlike a
  building it does not wait for them. A planet that cannot pay is refused.
- **A colony starts with the buildings of a first planet**, and with the original's 500 metal and 500 crystal instead of
  the full stock. Otherwise founding would pay for itself.
- **The genesis stays as it is.** It names the first planet, and the log names the others, so a replay founds them again.
- The rules are data like all others: `Phormulae.colonies` holds the technology, the number of planets by its level and
  the price. What a colony starts with belongs to the universe's birth (ADR 0021).

## Consequences

- When ships come, a flight can take the place of the button. Colonies that were founded without one stay valid,
  because the log replays as it was played.
- In the original, astrophysics needs espionage and the impulse drive, which do not exist yet. Of what those two need in
  turn, a laboratory at 3 and the energy technology at 1 remain.
- There are no places in space yet, so all colonies are alike. Temperature and size come with them.
- A planet cannot be given up.
