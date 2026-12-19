---
status: blocked
opened: 2026-12-19
priority: P2
blocked-by:
  - browser-keeps-the-save
  - cancel-is-a-log-entry
writable:
  - src/app/session.element.tsx
  - src/app/i18n.ts
  - src/app/i18n.spec.ts
  - src/app/save-file.ts
  - src/app/save-file.spec.ts
  - src/app/engine/session.ts
  - tests/save-file.spec.ts
  - PLAN.md
  - docs/plans/save-leaves-and-comes-back.md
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

- [ ] `tests/save-file.spec.ts`: export, log out, import, and the planet is the one that left.
- [ ] `save-file.spec.ts` refuses a file with a broken shape, one from another universe and one
      whose stock was edited by hand, each with its own message.
- [ ] No hardcoded text: the new strings are in `i18n.ts` in both languages.

## Outcome
