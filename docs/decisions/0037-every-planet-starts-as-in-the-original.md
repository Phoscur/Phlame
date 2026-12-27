# 0037 — Every planet starts as in the original

Status: accepted (2026-12), amends [0034](0034-a-colony-is-founded-by-command.md)

## Context

The first planet started with 10,000 of each resource, and a colony with the original's 500 metal and 500
crystal (ADR 0034). Prices and yields are those of the original by now (ADR 0032), and ten thousand pays for
the first twenty minutes of a game without a thought.

## Decision

**Every planet starts with 500 metal, 500 crystal and no liquid**, the first one and a colony alike.

## Consequences

- The universe needs one stock and not two.
- Liquid has to be made before anything asks for it. The laboratory and the robotics factory come after the
  synthesizer.
- Every save from before starts poorer in its replay, so orders are done later. The dialog of
  [0036](0036-every-save-moves-along.md) says which.
