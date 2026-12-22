---
status: landed
opened: 2026-12-07
priority: P2
writable:
  - src/data.server.ts
  - src/data.server.spec.ts
  - src/save-store.ts
  - src/save-store.spec.ts
  - src/engine.server.ts
  - src/engine.server.spec.ts
  - PLAN.md
  - docs/plans/save-store-behind-one-interface.md
  - docs/archive/plans/save-store-behind-one-interface.md
---

# Saves load and store through one `SaveStore`

## Problem

Persistence v2's P0 gave Phlame one save shape, `SaveJSON` (`engine/src/lib/EmpireLog.ts`).
Reading it is still ad hoc. `Data` in `src/data.server.ts` reads a session file, casts the
parsed JSON, and a malformed save is only caught later, when the engine rejects it as a
`SessionCorruptError` (401). `loadZeit` carries the same cast and a `TODO? would be great to
have zod`. M3's client-only mode needs the same save in localStorage, and today there is no
interface for a second backend to implement.

This is PLAN.md, Milestone 1, persistence v2 **P1**.

## Scope

**In:**

- A `SaveStore` interface with `load`, `save` and `exists`, keyed by session id.
- A zod schema for `SaveJSON` applied at the boundary on every load: a save that does not
  parse is refused there, with the zod issue in the error, before the engine sees it.
- The file backend: today's `Data` session methods trimmed to implement `SaveStore`.
  `zeit.json` stays where it is.
- `src/engine.server.ts` loads and saves sessions only through `SaveStore`.

**Out:**

- The localStorage backend itself: Milestone 3, client-only mode. This ticket only makes
  sure it can be written against the interface.
- The session middleware rework and the stale-cookie session bleed: persistence v2 P2.
- Migrating v1 saves: P0 decided against it ([ADR 0011](../../decisions/0011-universe-rules-hash.md)
  allows pre-1.0 saves to break).

## Acceptance

- [x] A spec round-trips a `SaveJSON` through the file backend unchanged.
- [x] A spec loads a save with a missing `genesis` and gets a schema error naming the field,
      not a 401 from the engine.
- [x] `src/engine.server.ts` no longer imports `Data` for sessions.
- [x] `npm run tsc && npm run lint` and `npx vitest run` are green; `npm run e2e` still
      passes its session flows.

## Outcome

`src/save-store.ts` holds the `SaveStore` interface (`load`, `save`, `exists` by session
id), its DI token `SAVE_STORE`, the zod `saveSchema` and `parseSave`. A save that does not
parse throws `SaveSchemaError`; its message is zod's pretty print, so it names the field
(`→ at genesis`). It extends `SessionCorruptError` and keeps code 401, so the player still
gets the logout hint. `NotFoundError` and `SessionCorruptError` moved there too, because
the browser backend needs them and must not import `fs`.

`FileSaveStore` in `src/data.server.ts` is the file backend. It took over `Data`'s session
methods and keeps the file format `{ sid, save }`. `Data` keeps `zeit.json`, the folder
setup and the ID generator. `EngineService` gets its store from `SAVE_STORE` and uses
`Data` only for zeit. The schema now refuses non-v2 saves, so the engine checks only the
universe and the replay.

Specs: `src/save-store.spec.ts` (schema), `src/data.server.spec.ts` (round trip, missing
genesis, bad JSON, SID checks) and a new case in `src/engine.server.spec.ts`. Local: the
three specs, `npm run tsc` and lint are green. The full suite and e2e ran in CI only and
passed on the first push (PR 111). Nothing went wrong.

The schema checks entities only for being objects; the engine rebuilds them and dev/test
verify them by replay. `zeit.json` still loads with a cast. Next: the localStorage backend
([browser-keeps-the-save](../../plans/browser-keeps-the-save.md)).
