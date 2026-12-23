# 0022 — Saves are handed over between tabs

Status: accepted (2026-12)

## Context

The static game keeps its save in localStorage (ADR 0010), and all tabs change it under one Web
Lock. That was not enough. Chromium keeps a copy of localStorage in every process and passes writes
on some time later. A tab could get the lock right after another tab had written, still read the
old save, and overwrite the other tab's order. In Edge this lost an order in up to half of the runs
of the browser test for it.

## Decision

Every write goes to IndexedDB first, whose transactions are ordered across tabs, and then to
localStorage, with the same text as before. Both copies carry a revision number.

One rule decides what the save is: **the copy with the higher revision is the save.** At the same
revision it is localStorage. Whoever gets the lock looks up both. Reading never writes.

A write counts as soon as one of the two has taken it. If neither does, the order is refused and
the old save stays.

Each base path has a database of its own, like it has a key of its own.

## Consequences

- Saves from before this decision load as they are: without a revision, they count as revision 0.
  So does a revision that is not a number, and the next write puts it right.
- The game starts, plays and logs out with a full localStorage, and also without IndexedDB. Without
  IndexedDB it is as safe as it was before.
- With a full localStorage the other tabs hear nothing of an order. They find it when they next
  look at the save.
- A player who deletes only the localStorage of the game gets the last save back from IndexedDB.
  Logout, and clearing all data of the site, remove it.
- Without Web Locks, on an insecure origin, two tabs can still order in the same moment and lose one
  order.

Two cases are known and left alone:

- A tab that still runs the version from before this decision writes to localStorage only, without a
  revision. Next to two new tabs its order can be lost, as before.
- A save pasted into localStorage by hand after a logout is taken for older than the logout if the
  revision was deleted with it. The import takes the same save.
