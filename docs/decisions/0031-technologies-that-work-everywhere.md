# 0031 — Technologies that work everywhere

Status: accepted (2026-12). Adds to [0028](./0028-a-laboratory-shortens-research.md) and
[0030](./0030-planets-know-what-the-empire-knows.md).

## Context

The original has technologies that change what every planet does. Plasma raises what the mines give. The
research network lets the laboratories of several planets work on one research. The rules could say neither.

## Decision

- **`productionBoosts` says how many times as much of a resource is produced** with a technology at its level.
  It counts for what a planet produces of that resource, and not for what it consumes. Plasma gives 1 % more
  metal, 0.66 % more crystal and 0.33 % more liquid with each level, as in the original.
- **`researchTime.network` names the technology that links laboratories, and what a laboratory is.** At level
  N, the N highest laboratories of other planets add their levels to the one on the planet that pays.
- **A laboratory only helps with what it could research itself**: it needs the level that the technology asks
  for. This too is the rule of the original.
- **The levels count as they stand**, as for the laboratory of the planet that pays. One that is done on
  another planet while a research runs counts for it from its start.
- **Laser, ion, shielding and hyperspace have no effect of their own yet.** They lead to plasma and to the
  network, and to ships later.

## Consequences

- Prices and needs of all six are those of the original. The network goes up to level 10, the others to 12.
- With one planet the network has nothing to link.
- A save moves along (ADR 0023), as nobody can have researched any of them.
