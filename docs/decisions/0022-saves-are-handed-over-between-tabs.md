# 0022 — Saves are handed over between tabs

Status: accepted (2026-12)

## Context

The static game keeps its save in localStorage (ADR 0010), and all tabs change it under one Web
Lock. That was not enough. Chromium keeps a copy of localStorage in every process and passes writes
on some time later. A tab could get the lock right after another tab had written, still read the
old save, and overwrite the other tab's order. In Edge this lost an order in about every fourth
run of the browser test for it.

## Decision

localStorage stays the place of the save, with the same text as before. Every write also stores a
revision number beside it, and puts the revision and the text into IndexedDB before the lock is
released. IndexedDB orders its transactions across tabs. Whoever gets the lock looks there first: if
the revision there is higher than the one in localStorage, it takes that text over.

Nothing waits for localStorage to catch up, so nothing can hang on it.

## Consequences

- Saves from before this decision load as they are: without a revision, they count as revision 0.
- A save written past the handover, by hand or by an older version of the game, is kept: it does not
  lower the revision.
- Without IndexedDB the game plays on, and is as safe as it was before.
- A player who deletes only the localStorage of the game gets the last save back from IndexedDB.
  Logout, and clearing all data of the site, remove it.
- Without Web Locks, on an insecure origin, two tabs can still order in the same moment and lose one
  order.
