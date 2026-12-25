# 0024 — The highest level is a rule

Status: accepted (2026-12)

## Context

A building could be upgraded without end, and only arithmetic stopped it: the price of the crystal mine
leaves int32 (ADR 0003) at level 38, the others at 40 to 43. Where a building is complete should be a
choice of the game, not the place where its numbers break. The scenes are drawn up to level 40.

## Decision

`highestLevel` is a value of each `PhelopmentRequirement` in the Phormulae, and so part of the
Phingerprint (ADR 0011/0014). Without it a phelopment has no highest level.

- `Economy.estimate` has no estimate for an upgrade from the highest level.
- `Empire.command` refuses such an order, counted from the orders that already wait, and logs nothing.
  An order that a later one counts on cannot be cancelled.
- A log that holds such an upgrade all the same still replays. The upgrade is voided.

**The first limits are 40 for the metal mine and the solar plant, and 35 for the crystal mine and the
liquid synthesizer.** They are not the end of the game. They reach as far as the scenes are drawn and
stay well inside int32. Nobody has played that far yet, and they are expected to rise.

## Consequences

- **Raising a limit keeps every save.** An order beyond the old limit never reached a log, so the replay
  under the new rules leads to the same snapshot and the save moves along (ADR 0023). Lowering one refuses
  the saves that are beyond it.
- Complete, the three mines need about 58,000 energy and one solar plant gives about 46,000. A second
  source of energy has its place there.
- Beyond level 37 for crystal, 39 for liquid and 42 for metal and solar the price does not fit int32.
  Limits up there need larger integers first, which changes ADR 0003.
