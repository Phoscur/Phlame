---
status: landed
opened: 2026-12-19
closed: 2026-12-23
priority: P2
writable:
  - src/app/session.element.tsx
  - src/app/i18n.ts
  - src/app/i18n.spec.ts
  - src/app/save-file.ts
  - src/app/save-file.spec.ts
  - src/app/engine/session.ts
  - src/app/main.ts
  - tests/save-file.spec.ts
  - PLAN.md
  - docs/plans/save-leaves-and-comes-back.md
  - docs/archive/plans/save-leaves-and-comes-back.md
  - docs/archive/plans/browser-keeps-the-save.md
---

# A save leaves as a file and comes back proven

## Problem

A save in one browser's localStorage is lost with that browser and can be shown to nobody. PLAN.md
asks for "Save sharing v1: export/import" in Milestone 3, and the hint for a lost session has
waited for an export since July.

The format is ready. `SaveJSON` v2 carries the genesis, the log and the universe's Phingerprint,
and replaying the log from genesis proves the snapshot.

## Decisions

- **A JSON file first.** A URL fragment waits until someone has measured a real save's size.
- **An import is replayed before it is accepted.** Schema, then Phingerprint, then the replay of
  its log from genesis against its snapshot. Each refusal says which of the three failed.
- **An import never overwrites silently.** It names what it replaces and asks, in the modal
  logout already uses.

## Scope

**In:**

- Export and import in the Session dropdown, in English and German.

**Out:**

- A list of several saves in one browser.
- Signatures and trust between players: ADR 0011 treats every shared save as unverified.

## Acceptance

- [x] `tests/save-file.spec.ts`: export, log out, import, and the planet is the one that left.
- [x] `save-file.spec.ts` refuses a file with a broken shape, one from another universe and one
      whose stock was edited by hand, each with its own message.
- [x] No hardcoded text: the new strings are in `i18n.ts` in both languages.

## Outcome

In the static game the Session dropdown offers "Export save" and "Import save". `proveSave` in
`src/app/save-file.ts` checks a file in three steps, and the dropdown says which one refused it.
What gets stored is the empire the replay built, not the snapshot from the file. A file that passes
opens the modal, which names both saves by empire, number of orders and tick. Nothing is stored
before Confirm.

Decided on the way:

- **Time away counts.** The file carries the tick of its last order. After an import the planet
  catches up to now, as if it had never left.
- **A save ahead of this clock is refused**, with the number of ticks it is ahead. Accepted, it
  would stand still and refuse every order as backdated until the clock got there (ADR 0020). Only
  the last order's tick counts, so a small difference between two clocks rarely matters.
- **A broken stored save can be left and replaced.** Export hands out the stored text as it is,
  under the name `phlame-broken-save.json`. Import works in that state too, and the modal says that
  the save it replaces cannot be loaded.
- **The served game shows neither entry.** Its save is on the server, and it would need routes to
  read and replace it, which are outside this ticket.
- **The lost-session hint** now says "could not be loaded", which is true in both games. It still
  names only Logout, because both games share it. In the static game the logout question now says
  that the save is deleted and can be exported first.
- **An empire's name in a file is untrusted.** The replay proves the rules, not the names, and
  `app-modal` writes its description as markup. The dropdown escapes it.

`writable` gained `src/app/main.ts`, which hands the browser session to the dropdown, and the
archived ticket before this one, whose links pointed here.

A review then found three faults:

- **An import replaced progress it had not shown.** If another tab played on while the question was
  open, Confirm dropped those orders. Now Confirm replaces only the exact save the question
  described. If it changed, nothing is stored and the question comes again with the new numbers.
- **A log with repeated or falling order numbers passed.** ADR 0012 wants them to rise strictly, so
  such a file is now refused as a failed replay. That includes a sandbox save whose history was
  rebased (ADR 0020). Import has to learn about it when rebase becomes a game feature.
- **Any file was read, however large.** One over 5 MB, about what localStorage holds, is now refused
  unread, with its own message.

Proven by `src/app/save-file.spec.ts` and `tests/save-file.spec.ts`. With the replay comparison
taken out, the edited stock and the missing order go through and their specs fail. With the escape
taken out, the e2e spec fails on an empire named like markup.

For the next slices:

- The replay gets slow much faster than the log grows, because `Phlame.upcoming` searches all echoes
  for every action. On a fast desktop, 100 finished builds take about 0.3 s and 300 take 4.5 s. The
  size limit does not bound that: 5 MB hold several thousand builds. `EngineFactory.createEmpire`
  has the same curve, 0.05 s and 1.1 s, and runs on every load and order. This needs an engine
  ticket.
- The catalog draws the Session dropdown closed and as the served game has it. The open menu with
  both entries is not in it.
- An import does not seal the past (PLAN.md, open question 4). In single-player the tick of the
  last order stays the frontier.
