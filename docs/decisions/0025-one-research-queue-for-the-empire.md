# 0025 — One research queue for the empire, paid by a planet

Status: accepted (2026-12). Answers what [0012](./0012-empire-owns-the-log.md) left open about research.

## Context

ADR 0012 puts technologies on the empire, as levels that the existing requirement machinery computes. It
did not say how many researches run at once, nor who pays. An empire has no mines and no stock of its
own.

## Decision

- **An empire has one research queue**, whatever the number of its planets. What is researched holds on
  every planet.
- **The planet on which a research is ordered pays for it**, from its own stock, with the same resources
  that buildings cost. There are no research points.

## Consequences

- With several planets, the choice of the planet that pays is part of the game: what it spends on
  research is missing in its own build queue.
- An order for a research names two entities, the empire that gains the level and the planet that pays.
  A replay advances both to the tick of the order first (ADR 0012).
- Crystal and liquid get a use beyond the first buildings.
- Technologies are a new field of the snapshot. ADR 0023 asks for its own rule there, so that a save from
  before research still moves along.

## Not decided here

- On which planet a laboratory has to stand for an order. One planet cannot tell the answers apart.
- Whether a laboratory shortens a research, and by how much: it does, see
  [0028](./0028-a-laboratory-shortens-research.md).
