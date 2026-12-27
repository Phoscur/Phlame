# 0033 — A planet has the name the player gives it

Status: accepted (2026-12). What a planet without a name is called has changed since:
[ADR 0035](0035-a-planet-is-given-a-name-by-its-id.md).

## Context

A planet is known by its id. The page calls it "Planet", or by its number when there are several. With a
second planet a player wants to call them something.

## Decision

- **`rename` is a command in the log**, like every other thing a player does. It counts at once.
- **The save has had a place for it all along**: `name` on each planet, which was always the id. As long as it is
  the id, the planet has no name, and the page falls back to its number in the language of the player.
- **A name has at most 20 letters**, on one line and without space around it. An empty one takes the name away.
- Two planets may have the same name. The id is what tells them apart.

## Consequences

- Saves stay as they are.
- A name is text that a player typed. Whatever shows it has to escape it, as the page does.
