# 0021 — The engine knows the universe, the app says which one

Status: accepted (2026-12; implemented the same day), amended the same month: the start is part of the
Phingerprint

## Context

A save is `genesis + log + snapshot` under a Phingerprint (ADR 0011/0012), and three programs
handle saves: the server, the static game in the browser, and the sandbox behind the console and the
MCP server. The engine only had the types. So each program wrote down for itself how a genesis is
made, which fields a save has, when a save belongs to the current rules, and how a snapshot is
compared with the replay of its log. The Phingerprint comparison stood in five files, the save
literal and the replay check in three each.

What kept this out of the engine was ADR 0014: a birth needs a starting stock and starting
phelopments, and those are Phlame's concrete types.

## Decision

- `Universe` in `engine/src/lib/Universe.ts` holds the Phormulae and what a newborn planet starts
  with. Every question that needs only these two is answered there: `genesis`, `birth`, `save`,
  `owns`, `prove`.
- The app creates the one universe it plays in (`src/app/engine/universe.ts`) and hands its
  resources and phelopments in. The engine keeps knowing none of them, and another rule set is just
  another `Universe`: the strategy search plays its faster rules that way.
- The newborn state is not part of the Phingerprint. It was not before, and hashing it now would
  give every stored save a foreign universe. Whoever changes the starting stock breaks the replay of
  every existing save without the Phingerprint saying so.
  **Amended:** it is part of it now, so a changed start is another universe, as a changed rule is. Since
  [ADR 0023](0023-saves-move-along-when-rules-add.md) that costs no save: one from before leads to the
  same planet and moves along.
  So how much a planet starts with is balancing like any price, and needs no decision of its own. The sandbox
  is an example: the same rules with a richer first planet, and by its Phingerprint a universe of its own.
- The engine answers, the caller judges: `owns` and `prove` return what they found. Which error
  follows, and whether production proves at all, stays with the server, the browser and the sandbox.
- Reviving entities from JSON stays the app's job (`EngineFactory`), as do clocks, stores and
  schemas.

## Consequences

- A change to the save format or to the proof has one place.
- `prove` replays the whole log. The server still skips it in production for that reason.
- A changed starting stock refuses the older saves as from another universe (amended, see above).
