# 0035 — A planet is given a name by its id

Status: accepted (2026-12). Changes what [ADR 0033](0033-a-planet-has-the-name-the-player-gives-it.md) shows
for a planet the player has not named.

## Context

Until the player named it, the page called a planet "Planet", or "Planet 2" when there were several. That
is no name for a place to build on.

## Decision

- **A list of names** in [`planet.names.ts`](../../src/app/planet.names.ts), of at most ten letters each. They
  are the same in every language.
- **The id draws the name.** An id is random, so the name is too. It stays the same afterwards, and nothing
  has to be stored.
- **Within an empire no name is given twice**, as long as there are enough. A later planet takes the next free
  one and changes none that is there.
- An empty name in the field brings the given one back.
- **Its picture is drawn the same way**, from twelve in [`public/planets`](../../public/planets). Name and
  picture do not go together. `npm run planets` draws the pictures anew from
  [`tools/planets/worlds.ts`](../../tools/planets/worlds.ts), and needs ffmpeg for it.

## Consequences

- Saves stay as they are, and a planet from before has a name too.
- Changing the order of the list, or its length, gives other names to planets the player has not named. With
  the pictures it is the same.
