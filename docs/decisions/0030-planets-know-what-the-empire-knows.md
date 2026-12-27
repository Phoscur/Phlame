# 0030 — Planets know what the empire knows

Status: accepted (2026-12)

## Context

Until now a technology only opened others. In the original, the energy technology also raises what a fusion
plant yields, and later ones change more. The technologies stand on the empire (ADR 0026), the yields are
worked out on each planet.

## Decision

- **An `Economy` is given the technologies of its empire**, beside the phelopments that stand on it. It reads
  them when it interprets the rules.
- **No save repeats them.** They are on the empire already. An empire hands them to its planets when it is
  made, and again at the tick at which a research is done.
- **What helps is part of the rule.** The new kind of Phormula, `compound`, is
  `coefficient * level * base ^ level`, the growth of the original. A `helper` names the phelopment that
  raises its base, and by how much.
- **The fusion plant takes the numbers of the original**: `30 * L * (1.05 + 0.01 * E) ^ L` energy for
  `10 * L * 1.1 ^ L` liquid, with E as the level of the energy technology. It needs the liquid mine at 5
  and the energy technology at 3.
- **It costs 900, 360 and 180 at level 1**, and 1.8 times as much with each further level (ADR 0032).

## Consequences

- A planet that is played alone, without an empire, knows no technology.
- A save from before the fusion plant moves along (ADR 0023).
- The plant takes the liquid it burns from the stock, unlike in the original. Without any it stands at 0 %
  until the player sets it again (ADR 0029).
