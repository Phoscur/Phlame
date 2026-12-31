# 0032 — The numbers of the original

Status: accepted (2026-12), amended by [0036](0036-every-save-moves-along.md): the saves from before move along

## Context

The game was meant to start with the numbers of the original, and to move away from them later. Three of
them were not: the yields grew with `L * L ^ 1.1`, every price was one level too high, and the computer
technology had a price and a need of its own. Whatever is added with the original's numbers is then out of
proportion. A fusion plant, for example, yields a quarter of such a solar plant at level 10.

## Decision

- **Yields and the energy they take grow with `L * 1.1 ^ L`**: 30 for metal, 20 for crystal, 10 for liquid and
  20 for the solar plant. The mines of metal and crystal take 10 energy, the liquid mine takes 20.
- **Level 1 costs the price in the table**, and each further level the factor more.
- **The engine stays as it is.** It charges `cost * factor ^ level`, and its specs hold that. The table of the
  game names the prices of level 1, and hands the engine what lies one step below.
- **The computer technology costs 400 crystal and 600 liquid, and needs a laboratory at 1.**

## Consequences

- **Every save from before is refused**, as soon as it has produced anything (ADR 0023). This comes together
  with ADR 0028, which refuses some of them anyway.
- The first levels are done in 20 seconds, which is as short as a build gets.
- At level 10 a mine yields 778 instead of 3777, at level 20 it is 4036 instead of 16191.
- **Builds and research go five times as fast as in the original**, and take one tick at least, so that early
  testers get on (2026-12-31). Yields stay. The numbers are balancing and stand in `pace`; the side menu shows
  them.
- Three numbers still differ. The original gives a planet a small income without any mine, the liquid mine
  depends on the temperature there, and a mine yields in an hour what it yields here in a tick, of which an
  hour of building time has 60.
