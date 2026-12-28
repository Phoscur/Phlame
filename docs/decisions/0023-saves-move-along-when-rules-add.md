# 0023 — Saves move along when the rules only add

Status: accepted (2026-12), amends [0011](0011-universe-rules-hash.md), amended by
[0036](0036-every-save-moves-along.md): no save is refused for its rules any more

## Context

A save belongs to the universe whose Phingerprint it carries, and any change to the rules makes a
new universe (ADR 0011). So every new building would have ended every game played before it. Moving
a save to other rules was out of scope until after 1.0, because it was expected to be complicated
to impossible.

It is simple in one case. A save is its genesis and its log, and the snapshot is what they lead to
(ADR 0012/0018). `Universe.prove` replays that already.

## Decision

A save from other rules is judged by its **outcome**, not by its rules. `Universe.adopt` replays its
log from the same genesis under the present rules. If that leads to the snapshot in the save, the
save moves into the present universe. If not, it is refused as before and left alone.

- Phelopments that the snapshot does not name are new. They are left out of the comparison and come
  with the replay, so the player finds the new building on every planet.
- What the present universe stores is the replay, under its own Phingerprint. The log stays as it
  was, command by command.
- A changed price or yield needs no rule of its own. It refuses every save it has already touched,
  and only those.
- A save of the present universe comes back untouched and is not replayed.

The browser, the import, the server and the sandbox all ask `adopt`. They differ in when they store:

- The browser stores a moved save when the game starts, so that all tabs compare the same text. If
  there is no room, the game goes on, and the save moves again with the next command.
- The server does not write when it loads, because a parallel request may have ordered meanwhile. The
  next command stores the moved save. Until then every request replays the log.

## Consequences

- New buildings no longer end a game. Balancing still does, for whoever has used what it changes.
- There is no way back: once moved, an earlier version of the game refuses the save. A tab that still
  runs that version cannot overwrite it. It starts anew, or refuses the next command.
- A build that is running when a price changes may be refused, or end at another tick.
- A save whose snapshot was damaged under other rules is reported as from another universe. The replay
  cannot tell the two apart.
- Something new in the snapshot that is no phelopment, such as a field for technologies, needs its
  own exception in `adopt`, or a home among the phelopments.
