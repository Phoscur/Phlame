# PLAN.md

Living plan for Phlame — written for Phoscur + AI agents, not a public roadmap.
Milestones, no dates (spare-time project; Easter has a POC tradition, nothing binding).
Update this file as work lands; move settled questions into [docs/decisions/](docs/decisions/README.md).
An item ready to build becomes a ticket in [docs/plans/](docs/plans/README.md).

## North star

A nice little single-player idle game you can play from static hosting, whose save you
can share — and whose architecture quietly prepares the 2.0 multiplayer vision.

Settled direction (see ADRs): static-first deployment with shareable saves
([0010](docs/decisions/0010-static-first-deployment.md)), event-sourced actions
([0009](docs/decisions/0009-event-sourced-actions.md)), one global lazily-caught-up
timeline ([0002](docs/decisions/0002-lazy-realtime-economy.md) — `zeit.json` + "o.d."
catch-up formalized, not per-session time).

### What a player plays for

Growth. A player gathers as much as possible, builds what makes gathering faster, and later trades:
first between planets of their own, then with allies.

- **1.0 is an economy game and nothing else.** The best save is the one whose economy **produced** the
  most by a given tick. Produced, not left in stock: what was invested counts, and hoarding wins
  nothing.
- **It is a strategy game: several strategies compete, and none of them always wins.** As long as
  empires do not touch each other, one best build list exists for every start, a program can find it,
  and the rest is bookkeeping. Growing numbers alone are an idle game without a decision in it. What
  can make strategies compete, none of it decided:
  - **An end nobody knows exactly.** Investing late wins a long game and loses a short one.
  - **Choices that exclude each other**, so that a specialist, an early grower and a hoarder are
    really different empires. Officers are the clearest case, see Milestone 2.
  - **Starts with different deposits**, so a memorised list is worth little.
- **A game has an end.** A match over a fixed span has a winner and can be played again, better. The
  endless idle game stays as the place to try things.
- **Trade between players comes after 1.0** and is a setting of the universe, see the 2.0 vision.
- **Armies, alliances and battles come after 1.0**, and are where most of the room for strategy
  opens up, because there empires finally touch each other: see the 2.0 vision.
- **Real money buys no advantage.** Comfort, such as a build queue or an overview of all planets,
  belongs to every player. Nothing that changes an empire happens outside its log, so a replay
  explains every save.

## Milestone 0 — Nail the foundations (before features)

Small decisions that get expensive to change once actions & persistence formats spread:

- [x] Fix `ID` to string — done 2026-07, [ADR 0019](docs/decisions/0019-string-ids.md);
      compiled without a single fix (`PhelopmentIdentifier` converges separately at M2).
- [x] Action schema defined — `engine/src/lib/EmpireLog.ts` (2026-07): `GenesisJSON`,
      `LogEntryJSON` (`{ seq, tick, type, concerns: ID[], payload }`, total order
      `(tick, seq)`), `ConsequenceJSON` (the ADR 0018 echo), `EmpireLogJSON` carrying the
      universe Phingerprint. Types now; the empire-log implementation fills them at M1.
- [x] Genesis defined — `Universe.genesis`/`Universe.birth` in the engine ([ADR 0021](docs/decisions/0021-engine-knows-the-universe.md);
      since 2026-07): deterministic birth under the current Phormulae, Phingerprint-guarded;
      `seed` reserved in the schema for future env derivations (Economy seed TODO).
- [x] Standing invariant test — `src/app/engine/replay.spec.ts` (2026-07):
      same genesis + same actions ⇒ same state for any tick split (incl. 100×1, through
      the waiting build queue). Grows into full `replay(genesis, log)` with M1's log.
- [x] **Rules as data** ([ADR 0014](docs/decisions/0014-rules-as-data.md)) — **complete**
      2026-07: `Phormulae` value object; lookups are kind-discriminated `Phormula`
      descriptors ([ADR 0015](docs/decisions/0015-phormula-descriptors-pure-building.md));
      `Phelopment` (ex-Building, [ADR 0016](docs/decisions/0016-phelopment-rename.md)) is
      pure state, the `Economy` interprets the rules; the universe **Phingerprint**
      ([ADR 0011](docs/decisions/0011-universe-rules-hash.md)) = FNV-1a over canonical
      JSON; and injection is done — `Phormulae.current` and all static shims are gone,
      every `Economy` takes its Phormulae explicitly. No hidden global state remains.
      Still open (M1): wire the Phingerprint into the save/action-schema.
- [x] CI green and **enforced** (2026-07): both workflows pass; main branch protection
      requires "Lint (fast fail)", "Test & Typecheck" and "e2e (playwright)" with
      `enforce_admins` — no direct pushes to main anymore, everything lands via green
      PRs. Check names hardened (matrix suffix removed, playwright job named).
- [x] DCO sign-off required for contributions — see CONTRIBUTING.md
      ([ADR 0013](docs/decisions/0013-open-source-monetization-deferred.md)).
- [ ] **License guardrail**: decide whether `engine/` switches to Apache-2.0 _before_
      merging the first substantial external engine contribution — after that,
      unilateral relicensing is off the table. Game stays AGPL either way (ADR 0013).

## Toolchain (2026-07 dependency upgrade to Node 24 + Vite 8)

Bumped everything to max and dropped babel. Notes for whoever touches the build next:

- **Standard decorators without babel**: `@joist/di` uses standard (2023-05) decorators.
  Vite 8 / Vitest 4 transpile with **Oxc, which does not transform standard decorators at
  any target or option** (verified: only `decorator.legacy` exists, wrong semantics for
  joist; upstream deliberately deferred until the spec stabilizes —
  https://github.com/oxc-project/oxc/issues/9170, no ETA). esbuild _does_ (at a target
  below esnext) and ships with the toolchain anyway (tsx bundles it) — so
  `vite.config.ts` has a tiny `esbuildDecorators` pre-plugin, **scoped to files that
  contain decorator syntax** (line-leading `@identifier`); everything else stays on the
  fast Oxc default path. `tsx` (preview/server) covers itself via `tsconfig.json` target
  ES2022. Watch #9170: when oxc lands ecma decorators, delete the plugin + explicit
  esbuild dep and set the Oxc target instead.
- Dropped deps: babel (all `@babel/*`, `vite-plugin-babel`), `vite-tsconfig-paths`
  (replaced by a one-line `resolve.alias`), `vite-plugin-dts` (lib `.d.ts` now via
  `tsc`). Added `esbuild` explicitly (the plugin imports it directly). `cross-env` stays:
  Node's `--env-file` can't replace it here — `start-server` needs `NODE_ENV=test` in a
  grandchild (`npm start` → vite), and `--env-file` is a node-process flag that Node
  explicitly forbids in `NODE_OPTIONS`. (Could instead drop the var entirely — it only
  prefixes e2e session files `test-` vs `dev-`; dev is already non-prod.)
- TS 6 / Vitest 4 config fixes: removed deprecated `baseUrl` (paths now `./`-relative),
  triple-slash ref is `vitest/config`.
- Lint: `.oxlintrc.json` turns off `no-unused-expressions` for `*.spec.ts` (chai-BDD
  getters like `expect(x).to.be.true`). Note the footgun: typo'd getters pass silently —
  reconsider if we ever move specs to call-style (`toBe(true)`).
- [x] **Dev server SSR fixed** (2026-07): Vite 8 no longer tolerates non-absolute module
      ids from the SSR loader — `@hono/vite-dev-server`'s `entry` must be
      `path.resolve('src/server.ts')` (a relative entry made every relative import in
      `server.ts` unresolvable: "Failed to load url ./html.element.server").
- [x] **Dropped `start-server-and-test` + `cross-env`** (2026-07): Playwright's built-in
      `webServer` (playwright.config.ts) starts/reuses the dev server, probes
      `/ready` for readiness (`/` would write a session file per poll) and passes
      `NODE_ENV=test` directly. `ci` script = `playwright test`. `tests/build.spec.ts`
      is `test.fixme` TDD for the M1 queue UI — flip to `test` when it lands.
- [x] `npm run build` works and CI runs it, under a sub-path too (2026-12-22)
      ([ticket](docs/archive/plans/static-build-finds-its-entry.md))
- [ ] The build queue's e2e passes on its first try, in Chromium too
      ([ticket](docs/plans/build-spec-passes-first-try.md))

### Vite+ migration (decided 2026-07-11, containers branch)

Vite+ (`vite-plus`, CLI `vp`) went **MIT / fully open source** with the 2026-03 alpha
(the initially considered company licensing was dropped) and bundles
Vite/Vitest/Oxlint/Oxfmt/Rolldown/tsdown behind one CLI (`vp check` =
fmt + lint + typecheck). Beta as of 2026-07 (v0.2.x — young, expect sharp edges).
The oxfmt reformat churn is acceptable on this branch — it already carries the
Prettify commit.

- [x] Migrated (2026-07-11): `vp migrate` + manual cleanup — `vite` aliased to
      `@voidzero-dev/vite-plus-core@0.2.4` via overrides, vitest pinned 4.1.10
      (identical to what we had; oxlint 1.72.0 too — a low-risk window). Two
      migrate artifacts reverted by hand: the `devEngines` block (npm 11 on host
      and in the node:24 images hard-fails on `onFail: download`) and a missing
      `tslib` (importHelpers lost its accidental transitive provider — now a
      direct devDep).
- [x] prettier → oxfmt landed as pure-reformat commit; prettier + eslint deps and
      configs dropped. oxfmt formats the WHOLE repo (md/json/yml included — wider
      than the old prettier scope, accepted). Options live in the `fmt` block of
      vite.config.ts (`--migrate=prettier` converted .prettierrc/.prettierignore;
      `endOfLine: auto` unsupported → dropped). One idempotency hiccup: a file
      needed a second `vp fmt` pass to satisfy `--check` — if that recurs, report
      upstream.
- [x] Scripts, Phorge verb table, CLAUDE.md, CI updated. Sharp edge found: the
      `oxlint` bin that vite-plus ships is an IDE/LSP wrapper — linting goes
      through `vp lint`, which does NOT auto-discover `.oxlintrc.json`; it needs
      `-c .oxlintrc.json` explicitly (npm `lint` script + phorge lint verb do).
      The file stays canonical because CI's fast-fail job runs standalone
      `oxlint@1.72.0` against it — that pin now tracks the vite-plus bundle,
      bump together.
- [x] Verified (2026-07-11, containerized via phorge after image rebuild): test
      12+19 files green, tsc clean, lint + fmt --check clean, e2e 12/12 across
      three browsers — `vp dev` serves the app in the phlame service, the
      standard-decorators esbuild pre-plugin survived the core swap, engine's
      `npx vitest` keeps resolving from the root install.

### Vite+ 1.0 (opened 2026-09-29, branch `agent/vite-plus-1`)

vite-plus 1.0.0 (2026-09-28) is rc.1 promoted without code changes. It bundles vite 8.3.1,
vitest 5.0.1 (a major), oxlint 1.85.0 and oxfmt 0.70.0, and its CLI needs Node
`^24.11.0` on our line. Sources:
[release notes](https://github.com/voidzero-dev/vite-plus/releases/tag/v1.0.0),
[Vitest 5 migration](https://vitest.dev/guide/migration).

- [x] Pins moved together: `vite-plus` 1.0.0, `vite` →
      `@voidzero-dev/vite-plus-core@1.0.0` in devDependencies and `overrides`,
      `vitest`, `@vitest/coverage-v8`, `@vitest/ui` 5.0.1 (vitest also in `overrides`),
      CI's standalone oxlint pin 1.72.0 → 1.85.0. The lockfile resolves one vite and
      one vitest; `engine/`'s `npx vitest` resolves the root 5.0.1.
- [x] Measured on the host before any code change: `vp fmt --check` clean (no oxfmt
      churn), `npm run tsc` clean, app 13 files / 97 passed + 1 todo and engine 19 files
      / 104 passed + 1 todo, the same counts as master.
- [x] Lint fallout: oxlint 1.85 newly reports `no-unused-vars` on the `_` parameter at
      `src/app/engine/resources.ts:96` (1.72 did not). CI runs `--deny-warnings`, so
      the fast-fail job stays red until this is fixed. Fixed by dropping the parameter:
      `resources.null` is now nullary.
- [x] Containerized proof: rebuild the runner and playwright images (the `npm ci`
      layer keys on the lockfile), then `run(test|tsc|lint)` and `run(e2e)` — `vp dev`
      on the new core, with the esbuild decorators pre-plugin, is unexercised so far.
      Rebuilt 2026-09-30: lint 0 warnings, tsc clean, app 97 + 1 todo / engine 104 +
      1 todo, e2e 18/18 across chromium, firefox and webkit.

### Vite+ 1.11 (2026-12-22, branch `agent/stack-on-vite-plus-1-11`)

vite-plus 1.11.1 bundles vite 8.4.4, vitest 5.1.2, oxlint 1.98.0 and oxfmt 0.83.0.

- [x] The core no longer shares the vite-plus version. Since 1.7 it encodes the
      bundled Vite: `vite` → `@voidzero-dev/vite-plus-core@8.4.4001`, not `@1.11.1`
      (that version does not exist). Pin it from `npm view vite-plus@<v> dependencies`.
- [x] CI's standalone oxlint pin 1.85.0 → 1.98.0.
- [x] Lint fallout: oxlint 1.98 warns on `/// <reference types='vite-plus' />` in both
      `vite.config.ts` files. The import from `vite-plus` already carries the types, so
      the line is gone.
- [x] oxfmt 0.83 reflows two continuation lines in PLAN.md and PLAN-CONTAINERS.md.
- [x] Decorators: oxc#9170 is still open, so the esbuild pre-plugin stays.

## Side quest — MCP CLI (engine-ui reborn)

Detailed plan: [PLAN-MCP.md](./PLAN-MCP.md) — prerequisites: rules-as-data (ADR 0014),
DOM-free config imports (app/engine barrel split), `tools/**` toolchain reach, zod-v4
SDK gate.

The old console engine-ui returns as agent tooling: a small stdio MCP server
(`@modelcontextprotocol/sdk`, one tsx script, e.g. `tools/mcp/`) wrapping
`EngineService`/`EmpireService` with tools like `new_session`, `advance_ticks(n)`,
`production_table`, `upgrade_building`, `show_log`. Lets AI agents actually _play_
the game deterministically — useful for the M0 invariant test, M1 queue debugging,
and M2 balancing runs ("play 10k ticks, show me the curves"). Not on the 1.0
critical path; build alongside M1.

## Side quest — containerized test & browser runners

Detailed plan: [PLAN-CONTAINERS.md](./PLAN-CONTAINERS.md) — ephemeral Docker runners
(Alpine for vitest/tsc/lint, official Playwright image for browsers) so agent-driven
test and browser runs never execute ad hoc on the host. C0 (infra) and C3 (agent
container: agy + claude themselves run containerized, Phorge HTTP as the only door
out) on this branch; C1 (CI switch) is a separate PR.

## Milestone 1 — Actions & building queue (the 1.0 core)

Started on the `game-actions` branch (2026-02): ActionFactory/EventFactory,
`Phlame.update` processes actions while fast-forwarding, zod-validated actions route,
empire middleware, e2e `build.spec` — plus a red test pinning a real energy-limit bug
(see below).

- [x] Energy limit bug fixed (2026-07): `EnergyCalculation.energies` sums rates first
      and applies the production _capacity_ directly as limit, instead of routing limits
      through `add()`, whose negative-net branch applies stock-withdrawal semantics
      (summing limits — 50 became 100; also mispinned as 40 in two other specs).
      Un-blocking the spec exposed two more `Phlame.update` bugs, also fixed: applied
      actions re-applied on the next update (boundary in `upcoming`), and ticks after
      the last action were not fast-forwarded; actions now apply in chronological order.
- [x] **Empire log landed 2026-07** (ADR 0012/0018): commands enter through
      `Empire.enqueue` — appends the trusted `LogEntryJSON` (`(tick, seq)` order,
      `concerns: ID[]`) and projects an Action into each concerned entity's queue
      (`Phlame.actions` is the projection; `consequence.at` = orderedAt, one meaning).
      `Phlame.update` appends **consequence echoes** (`${actionId}:started/:completed`,
      idempotent, deterministic) instead of mutating payloads — the ADR 0018 debt is
      paid. `Empire.applyLog(entries, tick)` replays in `(tick, seq)` order;
      `replay(genesis, log) ≡ interactive play` is green incl. regenerated echoes
      (replay.spec), callable as `replayCheck` (sandbox), `verify` (console) and
      `replay_check` (MCP). `cancel` refuses started builds (refunds are M2).
      Old `Event`/`EventFactory` shapes removed (superseded by `ConsequenceJSON`).
- [x] Building queue as first action type — **Wartefunktion landed 2026-07**
      (`phlame-mcp` branch): FIFO queue in `Phlame.update` waits until costs become
      affordable (`Economy.ticksUntilAffordable`), fetches them, builds for
      `Estimate.duration` (with `minBuildTime` floor in the Phormulae), applies the grade;
      queued actions serialize with the save and rehydrate (`EngineFactory`); UI queue + cancel + e2e `build.spec` green. The payload-mutation debt was paid with the
      empire log (above): [ADR 0018](docs/decisions/0018-actions-and-consequences.md)
      echoes replaced `startedAt`/`at` edits.
- [ ] Persistence v2: save = genesis + empire action log (+ snapshot as cache);
      file/localStorage backends behind one interface. Supersedes parts of ADR 0008.
      The console sandbox already saves `{genesis, empire}` with the log inside and
      restores replay-verified (2026-07); the app's `PersistedSession` follows.
      A stale/corrupt `sid` cookie now renders a hint towards Session → Logout
      (2026-07) — deliberately NOT auto-regenerated: the save might be recoverable
      once session export/import exists. NOTE the SSR still shows the last loaded
      empire in that case (session bleed) — fix with the session middleware rework.
      Laid out 2026-09 (with [ADR 0020](docs/decisions/0020-timewarp-unobserved-window.md)),
      each a green slice of its own:
  - [x] P0 — one save shape (**landed 2026-10**, #88): `SaveJSON { version: 2,
    universe, genesis, settings, empire }` unifies `EmpireLogJSON`, the sandbox's
        `SandboxSave` and `PersistedSession`; `actions` IS `empire.log`, the snapshot
        stays (O(1) load, open builds are state, ADR 0018) and is verifiable instead of
        trusted. No save-level tick — entities carry theirs, global time stays
        `zeit.json`. Sessions are born through `universe.genesis` + `universe.birth`, genesis +
        settings are captured per sid at load/birth, and **dev/test verify every loaded
        session against its replay** (`replay mismatch` → 401). **No v1 migration**: the
        birth tick is not recoverable (`zeit` in a v1 save was the last save time) — old
        sessions hit the Logout hint, ADR 0011 allows pre-1.0 saves to break.
  - [ ] P0b — who sees the time slider. Ruled 2026-12-23: **the slider is a development
        tool**, and a deployment decides whether it exists. Since 2026-12-26 `VITE_SANDBOX=on` does that
        (CONTRIBUTING.md), for the dev server too, and a player then opens the slider with
        the switch "Sandbox" in the menu. The browser keeps that choice, so
        `settings.timewarp` still waits in the save. Open, after a discussion: the truthful
        view of the past (P3a), without which the slider confuses players.
  - [x] P1 — `SaveStore { load, save, exists }` with a zod schema at the boundary
        ([ticket](docs/archive/plans/save-store-behind-one-interface.md))
        (replaces the late "corrupt = 401"); file backend = today's `Data` trimmed,
        localStorage backend new (M3 groundwork).
  - [ ] P2 — server: `sessionHelper` → session middleware for all routes (fixes the
        session bleed on a stale cookie). The rest of this slice (genesis birth,
        verify-on-load in dev/test, no v1 migration) landed with P0. Prod keeps
        trusting its cache: the middleware loads per request, a full replay per hit
        does not scale until compaction exists — and the per-sid genesis/settings map
        in `EngineService` grows for the process lifetime, both fine until then.
  - [ ] P3a — genesis reaches the client (`empire-ctx` attribute, kept with the first
        snapshot like the frontier): `EmpireService.verify()` in the browser, and the
        **truthful scrubber** — on `hold(T)` render `universe.birth(genesis).applyLog(log
    ≤ T, T)` as a view, `current` untouched; scrubber floor = `genesis.tick`,
        command floor stays the frontier (grade buttons disabled below it, not clamped).
  - [ ] P3b — the genesis extension as gameplay (single-player only, ADR 0020):
        ordering below the frontier with the timewarp setting on is a **rebase**,
        two-phase — precalculate `universe.birth(genesis).applyLog([...log, entry])`
        on the client, show the diff (every echo that moves, resources that vanish),
        accept explicitly, then the server re-derives the same state (deterministic,
        no snapshot transfer). The prerequisite landed 2026-12: a cancel is a log
        entry, so a rebase replays it. Never below a `sealed` tick — in shared
        universes the import tick seals the imported past (open question 4).
  - [x] Action sync v1 (2026-07): grade commands POST to
        `/empires/:eid/entities/:id/actions`; the server is tick-authoritative
        (ADR 0012) — it enqueues into the session's empire, persists the snapshot
        (the log serializes with it) and answers with the appended `LogEntryJSON`;
        the client AWAITS that response and projects it via `applyLog` (decided:
        no optimistic enqueue, no reconciliation — a tick is 10s). Handlers use the
        per-request empire captured by the middleware/sessionHelper, never the
        EngineService singleton (parallel requests swap it — was a live 403 race
        in e2e, incl. cookie-less catch-all requests minting surplus sessions).
        Cancel goes the same way since 2026-12: a `cancel` command in the empire
        log names the waiting action it cancels, replay closes it with a
        `cancelled` echo, started or unknown actions are refused with 409
        (refunds stay M2). ([ticket](docs/archive/plans/cancel-is-a-log-entry.md))
  - [x] Timewarp v1 (2026-09, [ADR 0020](docs/decisions/0020-timewarp-unobserved-window.md)):
        the slider backdates commands into the unobserved window above the empire's
        `lastTick` (`Empire.enqueue` refuses anything below, the route clamps to the
        server's tick, 409 on refusal); the client rebuilds from the loaded snapshot +
        log so a backdated command shows its true state (e2e `timewarp.spec`). The
        "Timewarp to Genesis" toggle is gone; the sandbox keeps the rebase as
        god mode (`Sandbox.rebase`). Debt paid on the way: `Empire.seq` numbered
        from the last row, duplicate seqs after a rebase. Left knowingly: the held
        label shows the present economy — the truthful scrubber
        (`universe.birth(g).applyLog(log, t)`) needs the genesis client-side (persistence
        v2), and old sessions that used the genesis toggle will fail replay then.
- [ ] UI: queue display, cancel, time-remaining (Zeitgeber `passed` helps).
      Queue capacity is ruled by `Phormulae.queueSlots` (a `constant` Phormula, 2026-07;
      enforced in `Phlame.add`) — NOTE: it counts _all_ open actions; differentiate per
      queue kind once non-build actions exist (transports, M2).
  - [x] Correct completion ETA (2026-07): `Phlame.queue` simulates the Wartefunktion
        ahead (pure) and yields `startAt`/`completeAt` per open command (`Infinity` =
        never affordable, FIFO-blocking); the queue row shows `completeAt` instead of
        the misleading orderedAt, styled distinctly (dashed border) from building rows.
  - [ ] Remaining-ticks countdown: rows re-render every tick, so
        `completeAt - lastTick` is the remaining count — show "N ticks" (i18n slot,
        maybe real time via `msPerTick`) and a progress bar from `startAt → completeAt`;
        "waiting" state (not started) should read differently from "building".
    - [x] "N ticks" (2026-10-31): a queued row reads `(in N ticks)`, `(completing)` at 0
          or less, `(waiting for resources)` for `Infinity`; `building.queue.remaining`
          and `building.queue.completing` in en/de, `building.queue.eta` retired. The
          first change a worker wrote through phorge-rust (agy Gemini 3.8 Flash).
    - [ ] Still open: the progress bar, real time via `msPerTick`, and "waiting" (not
          started) reading differently from "building" for an affordable row.

## Milestone 2 — Gameplay depth

- [x] The laboratory, up to level 12. It costs metal, crystal and liquid. Research goes
      1 + level times as fast with it, and stands still while it changes its level
      ([ADR 0028](docs/decisions/0028-a-laboratory-shortens-research.md)).
- [x] Research: the empire is a Phlame whose phelopments are the technologies
      ([ADR 0026](docs/decisions/0026-the-empire-researches-as-a-phlame.md)). The energy technology is
      the first. It raises what a fusion plant yields.
- [x] The fusion plant, up to level 20, with the numbers of the original
      ([ADR 0030](docs/decisions/0030-planets-know-what-the-empire-knows.md)). It stands at 0 % once
      there is nothing to burn, until the player sets it again.
- [x] The player sets the output of a mine or a power plant, from 0 to 100 % in tens
      ([ADR 0029](docs/decisions/0029-the-player-sets-the-output.md)).
- [x] Laser, ion, shielding, plasma and hyperspace technology and the research network, with the numbers
      of the original ([ADR 0031](docs/decisions/0031-technologies-that-work-everywhere.md)). Plasma
      raises what the mines give, the network adds up the laboratory levels of several planets.
- [ ] The technologies of ships: weapons, armour, espionage, drives, astrophysics. They wait for ships.
- [x] The robotics factory, up to level 12: a planet builds 1 + level times as fast
      ([ADR 0027](docs/decisions/0027-what-builds-faster-is-a-rule.md)).
- [x] The nanite factory, up to level 8: each level halves the build times. It needs robotics 10 and the
      computer technology at 10. Its card comes into sight with robotics at 8. That is up to the page,
      not a rule of the game, and the eye in the menu shows it earlier.
- [x] Yields, prices and the computer technology go by the numbers of the original
      ([ADR 0032](docs/decisions/0032-the-numbers-of-the-original.md)).
- [ ] More special buildings, better assets/building images. Building faster costs resources that are
      then missing elsewhere.
- [ ] Idea, not decided: **officers as a choice**. An empire that reaches a certain level, or meets
      another condition, picks exactly one, for example for mines, for research or for energy. The
      pick rules the others out, which is what makes it a strategy. Open: whether it is final, and
      which conditions open it. The pick is an action in the log.
- [x] A planet can be renamed ([ADR 0033](docs/decisions/0033-a-planet-has-the-name-the-player-gives-it.md)),
      and has a name of its own until then ([ADR 0035](docs/decisions/0035-a-planet-is-given-a-name-by-its-id.md)).
- [x] Colonies: astrophysics makes room for them, and a button founds one
      ([ADR 0034](docs/decisions/0034-a-colony-is-founded-by-command.md)). Without ships for now.
- [ ] Ships, and with them transports between Phlames (paired actions on two entities, the first
      cross-entity consistency test). A flight can then take the place of the button.
- [ ] Rules as named presets. A preset is one complete `Phormulae`. The first is `classic`: the
      UGamela-era buildings and numbers. The live buildings and technologies already carry them. It
      stays frozen, so every new balance is measured against it with the same build lists.
      Still missing, besides the technologies of ships:
  - [ ] Storages, which limit how much of a resource a planet keeps.
  - [ ] A hangar that builds ships with cargo space.
  - [ ] The space on a planet, and what expands it.
  - [ ] Requirements where one of several is enough.
  - [ ] The liquid mine by temperature: its yield times `1.28 - 0.002 * maxTemperature`.
- [ ] Every rule that can differ is a switch in the `Phormulae`, never an `if` on the environment.
      The switch is then part of the Phingerprint (ADR 0011): two universes with different switches
      are different universes, and a replay knows which rules it ran under.
- [ ] Balancing pass — the game's own balance still moves away from UGamela (decided 2026-07), as a
      second preset beside `classic`. Where the tables live (code vs data) is still open
      and feeds the rules hash (ADR 0011).

## Milestone 3 — Static-first release (1.0)

The way to a game anyone can open, one ticket at a time, in this order:

1. [The build finds its entry](docs/archive/plans/static-build-finds-its-entry.md), landed
2. [Saves go through one store](docs/archive/plans/save-store-behind-one-interface.md), landed
3. [The browser keeps the save](docs/archive/plans/browser-keeps-the-save.md), landed
4. [Every component shows in a catalog](docs/archive/plans/components-show-in-a-catalog.md), landed: the
   base for a restyle
5. [Pages serves the game](docs/archive/plans/pages-serves-the-game.md), landed: anyone can play at
   <https://phoscur.github.io/Phlame/>
6. [A cancel is a log entry](docs/archive/plans/cancel-is-a-log-entry.md), landed
7. [A save leaves as a file](docs/archive/plans/save-leaves-and-comes-back.md), landed: two players can
   compare games

Beside the order: [every pull request shows its screens](docs/archive/plans/pull-request-shows-its-screens.md), landed,
[the catalog reloads live from a container](docs/archive/plans/catalog-reloads-in-a-container.md), for
the restyle, landed, and [a modal may be opened before it is on the page](docs/archive/plans/modal-opens-before-it-connects.md),
landed.

- [x] Client-only mode: `EngineService`-equivalent in the browser, localStorage
      persistence, no server required at runtime (ADR 0010).
      ([ticket](docs/archive/plans/browser-keeps-the-save.md))
- [x] Full static build deployed (GitHub Pages class hosting).
      ([ticket](docs/archive/plans/pages-serves-the-game.md))
- [x] Component catalog: every element in every state on one page, the base for a restyle.
      ([ticket](docs/archive/plans/components-show-in-a-catalog.md))
- [x] A phone reaches every control, and the size and weight classes work again.
      ([ticket](docs/archive/plans/phone-reaches-every-control.md))
- [x] Save sharing v1: export and import as a JSON file. A URL waits for a real save's size.
      ([ticket](docs/archive/plans/save-leaves-and-comes-back.md))
- [ ] Service worker / PWA: offline, cache (roadmap: "hono local storage cache in SW").
- [x] Colours by role, each with a night and a day value, and the player's choice
      between them ([design guide](docs/design-guide.md)).
- [x] Every save moves along when the rules change, and a dialog says what comes later
      ([ADR 0036](docs/decisions/0036-every-save-moves-along.md)).
- [x] A harder move: a planet starts with what the original gives it, 500 metal, 500 crystal and no
      liquid. The 10,000 of each were for testing, and the sandbox keeps them (`VITE_SANDBOX`).
- [ ] **Who wants to keep the old rules forks the game.** The dialog of a save that moves offers a second
      way on: fork the game on GitHub and stay on the version the save is from, for a while or for good. A
      fork already gets its own site ([README](README.md)), and the save goes there as a file. This is
      where a player enters the open source game: the fork is theirs, rules included. Needs a branch for
      each set of rules that builds its own site, and a test that builds it and plays the save there. A
      real fork on GitHub is tested by a script outside CI, because it is slow. Open: how few steps GitHub
      lets the way have, and what the dialog says to someone without an account.
- [ ] Polish: i18n completeness, e2e core flows.

## Matches — two players before multiplayer

Two players can compete today without a shared universe, because a game is its genesis and its
log. Both start from the same genesis, each writes a build list, both play the same number of
ticks, and `verify` replays each side. The console is enough to play one (`npx tsx
tools/console/main.ts`).

All five trials ran before the yields and prices of the original (ADR 0032), so their numbers no
longer hold. Repeat them before a decision rests on them.

First trial, 2026-12-19, five upgrades each, 1000 ticks, both sides verified:

| build list                            | metal  | crystal | energy |
| ------------------------------------- | ------ | ------- | ------ |
| solar, metal, crystal, solar, metal   | 304585 | 94830   | +58    |
| metal, metal, crystal, crystal, solar | 126016 | 86921   | −114   |

Second trial, 2026-12-22, same start, a short against a long game. Sums count metal, crystal and
liquid alike:

| build list                            | after 100 | after 3000 | metal/tick | energy |
| ------------------------------------- | --------- | ---------- | ---------- | ------ |
| solar, metal, crystal, solar, metal   | 61115     | 1183415    | +301       | +58    |
| metal, metal, crystal, crystal, solar | 44737     | 618937     | +119       | −114   |
| solar, liquid, solar, metal, crystal  | 46242     | 698742     | +129       | +105   |

The first list wins at every horizon, so short against long splits nothing yet. All five upgrades
are done before tick 100: the start holds 10000 of each resource, and an upgrade costs about 150.
Nothing is scarce, so nothing has to be weighed. Energy decides the rest: the second list has the
same metal mine as the first and gets a third of its yield. Liquid earns +10 a tick and buys
nothing yet.

Third trial, 2026-12-23: `npm run strategies` searches for the best list instead of comparing
three, and the engine replays every list it reports. The goal is what the economy produced, all
resources alike. M metal, C crystal, L liquid, S solar. The last three columns judge one list at
all three ends, as a share of the best possible there. A list judged after its own end plays on as
well as it can.

| start       | best for  | build list                    | at 50 | at 200 | at 1000 |
| ----------- | --------- | ----------------------------- | ----- | ------ | ------- |
| 500 of each | tick 50   | MSMSMSC                       | 100%  | 99.0%  | 99.9%   |
| 500 of each | tick 200  | MSMSMMSMSMSCCCC               | 99.2% | 100%   | 99.7%   |
| 500 of each | tick 1000 | MSMSMMSMSMSCCMSCMSCCMSCCSLLLL | 99.2% | 98.0%  | 100%    |
| nothing     | tick 50   | MSMSML                        | 100%  | 93.0%  | 98.6%   |
| nothing     | tick 200  | MSMSMMSMSMSCCCL               | 100%  | 100%   | 99.0%   |
| nothing     | tick 1000 | MSMSMMSMSMSCCMSCMSCCMSCCSLLL  | 100%  | 98.6%  | 100%    |

- **Counting all resources alike, one opening wins at all three ends**: metal and solar in turn,
  crystal later, liquid last.
- **An end nobody knows does not make a strategy yet.** Guessing it wrong costs up to 2 percent
  from 500 of each, and up to 7 from nothing. Whoever played for the wrong end recovers nearly all of it later.
- **At today's build times 500 of each is not scarce.** The same three lists win from 10000 of
  each. A planet builds one thing at a time, so build time limits it before resources do.
- **Weighing the resources changes the opening but not that.** With crystal at 1.5 and liquid at 3,
  solar comes first and crystal earlier, and the wrong end costs at most 6 percent.

The search keeps the few best ways to reach the same levels, so its winners are the best it found
and not proven best. For the plain sum 1, 4 and 16 of them find the same lists up to tick 200. With
weights, a wider search still finds up to 1 percent more.

Fourth trial, the same day: builds ten times as fast (`--faster 10`), so that resources run out
first. 500 of each to start, 32 ways kept, and 128 find the same.

| what counts       | best for | build list            | at 20 | at 50 |
| ----------------- | -------- | --------------------- | ----- | ----- |
| produced          | tick 20  | MSMCSMSMCSMCSCC       | 100%  | 98.7% |
| produced          | tick 50  | MSMCSMSMCSMMSMSCMSCCC | 97.6% | 100%  |
| left in the stock | tick 20  | MSMCSMSMMSC           | 100%  | 98.3% |
| left in the stock | tick 50  | MSMCSMSMCSMMSMSCM     | 76.9% | 100%  |

- **Scarce resources alone do not make strategies compete either.** Counting what was produced, the
  two lists share their first eleven builds and differ by less than 3 percent.
- **What counts at the end matters more.** If only the stock counts, whoever is still investing
  when the game ends early loses 23 percent. Part of that is simply the price of the one build
  still running. Whoever stopped investing too soon loses 2. At today's speed the first number is 7
  (ends 50 and 200). It also rewards hoarding, which the goal of 1.0 rules out, so it is a finding
  and not a plan.

Fifth trial, 2026-12-25: one officer, picked at birth, who adds 25 percent (`npm run strategies --
--officers 25`). Metal, crystal, liquid and energy raise the yield of one building, builds makes
every build a quarter faster. Each officer plays the best list found for it, and the number is its
share of the best officer in that row. "Weighed" counts crystal 1.5 and liquid 3 times. Tick
1000 kept 8 ways, the others 16, and was not played from nothing.

| start       | what counts | at tick | none  | metal    | crystal | liquid | energy | builds   |
| ----------- | ----------- | ------- | ----- | -------- | ------- | ------ | ------ | -------- |
| 500 of each | produced    | 50      | 76.5% | 94.6%    | 77.8%   | 76.5%  | 83.5%  | **100%** |
| 500 of each | produced    | 200     | 81.1% | **100%** | 82.4%   | 81.1%  | 86.3%  | 97.4%    |
| 500 of each | produced    | 1000    | 82.7% | **100%** | 87.2%   | 82.7%  | 88.7%  | 94.8%    |
| 500 of each | weighed     | 50      | 76.8% | 92.3%    | 87.4%   | 76.9%  | 85.0%  | **100%** |
| 500 of each | weighed     | 200     | 81.7% | 96.9%    | 90.9%   | 81.7%  | 87.8%  | **100%** |
| 500 of each | weighed     | 1000    | 86.4% | **100%** | 95.7%   | 87.8%  | 93.6%  | 99.9%    |
| nothing     | produced    | 50      | 75.1% | **100%** | 76.3%   | 75.1%  | 81.6%  | 88.7%    |
| nothing     | produced    | 200     | 79.4% | **100%** | 80.5%   | 79.4%  | 84.6%  | 94.5%    |
| nothing     | weighed     | 50      | 77.6% | **100%** | 86.5%   | 77.6%  | 83.7%  | 93.5%    |
| nothing     | weighed     | 200     | 81.7% | 99.0%    | 90.7%   | 81.8%  | 89.0%  | **100%** |

- **Officers are the first rule that makes a real choice.** Faster builds win a short game with
  something in the stock, by 5 to 8 percent. More metal wins from nothing, by 6 to 11 at tick 50.
- **The two that win play almost the same list**, metal and solar in turn. So the choice is the
  officer and not yet the way to build.
- **Only the crystal officer opens quite differently**, from 500 of each when crystal weighs more: SCCSCS, crystal before
  metal. It still ends 4 to 14 percent behind the best.
- **At equal strength three of the five are never worth picking.** Liquid adds next to nothing,
  because it buys nothing and comes last.
- At 10 percent the order from 500 of each stays the same up to tick 50, and at tick 200 metal and
  builds are level.

Sixth trial, 2026-12-27 (under the ADR 0032 numbers of the original): baseline `produced` against a
bottleneck **`sets`** goal (`min(metal/3, crystal/2, liquid)`), 500 of each to start, width 8
(`npm run strategies -- --start 500 --ends 50,200,500 --goal sets --width 8`).

| goal     | best for | build list                 | at 50  | at 200 | at 500 |
| -------- | -------- | -------------------------- | ------ | ------ | ------ |
| produced | tick 50  | MSMSCMSCM                  | 100.0% | 99.9%  | 100.0% |
| produced | tick 200 | MSMSCMSMMSCMSMSCCL         | 98.3%  | 100.0% | 98.3%  |
| produced | tick 500 | MSMSCMSMMSCMSMSCMSCCMSCL   | 98.3%  | 99.0%  | 100.0% |
| sets     | tick 50  | LSLSMCSC                   | 100.0% | 100.7% | 100.1% |
| sets     | tick 200 | SLLSCMSMLCSSCLMSL          | 98.1%  | 100.0% | 100.0% |
| sets     | tick 500 | SLLSMCSCLMSSLMCSMCLSLSCMMC | 98.1%  | 99.7%  | 100.0% |

- **Under ADR 0032, `produced` still collapses to one opening**: metal and solar first, liquid
  nowhere until build 18.
- **`sets` breaks `MSMS...` immediately.** Liquid and solar open, and all four buildings stay
  interleaved. Playing the `produced` champion (`MSMSCMSMMSCMSMSCCL`) under `sets` at tick 200
  scores 110 against 7,888.

Seventh trial, 2026-12-27: **structural doctrines** instead of flat percent officers (`npm run
strategies -- --doctrines --start 500 --ends 50,200,500 --goal sets --width 8`), all expressed in
`Phormulae` and replay-verified on the real engine:

- `overdrive` (extractive): mines +40% yield and 1.5× build speed, but +60% energy demand and
  running metallic upkeep (`-6 * L * 1.1^L`) on crystal and liquid mines.
- `regenerative`: solar +50%, crystal/liquid energy demand -30%, mines +10%, but builds 0.75× speed.
- `industrial`: 2× effective build speed, but +35% upgrade cost on every building.

| start       | goal     | at tick | none  | overdrive | regenerative | industrial |
| ----------- | -------- | ------- | ----- | --------- | ------------ | ---------- |
| 500 of each | produced | 50      | 64.3% | 90.1%     | 67.5%        | **100%**   |
| 500 of each | produced | 200     | 67.5% | 92.7%     | 72.5%        | **100%**   |
| 500 of each | produced | 500     | 70.4% | 94.3%     | 76.2%        | **100%**   |
| 500 of each | sets     | 50      | 69.7% | **100%**  | 75.5%        | 97.4%      |
| 500 of each | sets     | 200     | 67.9% | 88.7%     | 75.9%        | **100%**   |
| 500 of each | sets     | 500     | 69.2% | 85.3%     | 80.2%        | **100%**   |
| nothing     | sets     | 50      | 73.7% | **100%**  | 85.2%        | 93.9%      |
| nothing     | sets     | 200     | 70.7% | 88.7%     | 79.4%        | **100%**   |
| nothing     | sets     | 500     | 69.8% | 85.5%     | 81.8%        | **100%**   |

- **Structural doctrines split both the winner and the build order.** On `sets`, `overdrive` wins
  short games (@50, by 2.6–6.1%) while `industrial` wins long ones (@200/@500, by 11–15%) as
  `overdrive`'s upkeep and energy demand compound.
- **Each doctrine forces its own opening:** on `sets` from 500, `overdrive` builds a solar/metal
  backbone (`SMLSSLCSSMLCS...`), `regenerative` opens double liquid with no solar first
  (`LLSMCSC` / `LSMLCSLC...`), and `industrial` cycles all four (`SMLSLSMCSCLL...`). Using the wrong
  list costs half your score: playing `industrial`'s list under `overdrive` scores 4,168 vs 8,388
  (under orbit below).
- **Finding on `regenerative`:** even with +50% solar and -30% C/L energy, a -25% build-speed
  penalty still loses to `industrial`'s 2× build speed while build time bottlenecks before stock.
  Next tuning pass: penalize `industrial` harder on costs/upkeep, or trade `regenerative` on peak
  yield rather than build speed.

Eighth trial, 2026-12-27: **solar orbit cycle** (`--orbit 40,0.5`: 20 ticks perihelion at 1.5× solar,
20 ticks aphelion at 0.5× solar, repeating every 40 ticks), 500 of each, width 8:

| goal     | at tick | none  | overdrive | regenerative | industrial | none opening (orbit) |
| -------- | ------- | ----- | --------- | ------------ | ---------- | -------------------- |
| sets     | 40      | 76.5% | 96.1%     | 83.5%        | **100%**   | LSSSL                |
| sets     | 200     | 65.6% | 89.8%     | 80.0%        | **100%**   | LSSSMLCLCSCMMLSLMC   |
| sets     | 480     | 68.6% | 89.2%     | 84.3%        | **100%**   | LSSSMLCLCSCMMLSLCMS… |
| produced | 40      | 63.7% | 87.5%     | 73.2%        | **100%**   | MSCMSSS              |
| produced | 200     | 67.7% | 92.9%     | 78.9%        | **100%**   | MSCMSSMMMSMCMCSCS    |
| produced | 480     | 70.6% | 96.4%     | 82.9%        | **100%**   | MSCMSSMMMSMCMCSCSCM… |

- **Orbits reward timing, not just ratios.** Under `produced`, the search exploits the bright first
  20 ticks (`MSCM`) and slams triple solar (`SSS`) into the eclipse; under `sets`, it opens `LSSS`.
  Playing the calm `sets` champion (`SLLSCMSMLCSSCLMSL`) in the `40t ±50%` orbit scores 5,779 vs
  6,130 (a 5.7% penalty for ignoring the cycle).
- **`regenerative` closes the gap under orbits** (from 75.9% → 80.0% at 200, 80.2% → 84.3% at 480),
  confirming that harsh planet environments naturally separate solar-efficient builds from extractive
  ones.

### Benchmark runs to play against (`--play` / `--vs`)

Any build list (`M`, `C`, `L`, `S`) can now be played head-to-head in the CLI against a benchmark:

- **Classic ADR 0032 `sets` @ 200 (start 500):** benchmark `SLLSCMSMLCSSCLMSL` — **7,888 sets**
  (`M 23,664, C 16,287, L 7,897`):
  `npm run strategies -- --play <YOUR_LIST> --vs SLLSCMSMLCSSCLMSL --start 500 --ends 200 --goal sets`
- **Orbit `40,0.5` + `overdrive` `sets` @ 200 (start 500):** benchmark `SMLSSSLCLMCSMMSCLSLMCMC` —
  **8,388 sets** (`M 25,316, C 16,776, L 8,506`):
  `npm run strategies -- --play <YOUR_LIST> --vs SMLSSSLCLMCSMMSCLSLMCMC --start 500 --ends 200 --goal sets --doctrine overdrive --orbit 40,0.5`
- **Orbit `40,0.5` + `none` `sets` @ 200 (start 500):** benchmark `LSSSMLCLCSCMMLSLMC` —
  **6,130 sets** (`M 18,600, C 12,386, L 6,130`):
  `npm run strategies -- --play <YOUR_LIST> --vs LSSSMLCLCSCMMLSLMC --start 500 --ends 200 --goal sets --orbit 40,0.5`

- [x] Test the strategies before building them (2026-12-23): `tools/strategies/strategies.ts`. A rule is
      good when no list beats all the others. Today's rules fail this, as expected.
- [x] Beyond-OGame strategy trials in the harness (2026-12-27): bottleneck `sets` goal, structural
      doctrines (`overdrive` / `regenerative` / `industrial`), solar orbit cycles (`--orbit`), and
      head-to-head CLI matches (`--play` / `--vs`).
- [ ] Count what an economy produced, and let that decide a match. The search does; a match still
      compares stocks. Open: whether metal, crystal and liquid weigh the same or score as `sets` /
      timed universe contracts.
- [ ] Next trial: tune `regenerative` vs `industrial` (so all three doctrines win their own horizon
      or orbit/planet type), then test depleting veins (colony timing) and heat/overdrive regulation
      as engine-level rules (beyond OGame formulas).
- [ ] Two players who never see each other's list until both are in.
- [ ] A match between two browsers, by exchanging save files (Milestone 3, step 7).
- [ ] Agents and forks as opponents, over the `phlame-game` MCP server.

## 2.0 vision — Combat, trade, shared universes

Not scheduled; 1.0 architecture must not block it (that's why event sourcing + global
time + rules versioning land first).

- Ships, ships, ships — fleets, trade (order, deliver & pickup), combat. Early entity
  and scenario sketches (Moon, Shipyard, Fleet missions, Galaxy/Solarsystem events)
  survive in [docs/artifacts/actions.md](docs/artifacts/actions.md).
- Trade, as a setting each universe picks. Each step works without the next one:
  1. **Letters.** A message board and transports. Players agree in words and deliver on trust, so
     a broken promise is part of the game.
  2. **Crossed deliveries.** Both sides accept one swap. Both cargos are locked at that moment and
     both transports leave, so either both arrive or neither does. No trustee holds anything: it
     is one log entry that concerns two empires.
  3. **A market.** Offers stand open to everyone and the swap of step 2 runs by itself. Prices are
     ratios between resources.
  4. **A currency.** Only worth adding when swapping directly gets in the way. A resource may
     become money on its own before that.

  What a swap costs is for the players to settle, by haggling or by the market. An alliance may
  then favour its own members and shut others out: protectionism is a strategy too.

- Raiding: a fleet attacks a planet and carries off part of its stock. It gives hoarding a risk,
  makes defence and timing worth something, and lets a fighting empire live off a building one.
  The genre also shows how it goes wrong: the same weak planets are farmed again and again until
  their players give up, and then the abandoned planets are farmed on. Raiding should stay a
  strategy without driving players out, and by rules that make sense inside the world: a raid does
  not bring less merely because it is the third one.
  - **Beginners are protected.** A new empire cannot be attacked at first. Open: until when, and
    whether far stronger empires stay barred after that.
  - **Fleets can be intercepted**, above all on the way home with their loot. A raid is then a risk
    for the raider too, and allies have something to do.
  - Idea: distance costs fuel and time, so a planet that was just emptied is not worth the flight.
  - Open: what becomes of an abandoned planet. Producing forever with nobody there to maintain it
    does not make sense.
- Shared encrypted snapshots in common data repos; action collision resolution;
  timewarp detection after espionage (replay someone's log to audit it).
  - A save is made of blocks named by their hash, so a changed block shows and an equal one is
    stored once. The universe has such a name already
    ([ADR 0011](docs/decisions/0011-universe-rules-hash.md)).
  - Not everything lies open. A block belongs to one empire and only its owner reads it. What two
    empires share, a trade contract for example, is encrypted once more with a key both have.
- P2P universes: α (every repo its own universe), Ω (anything compatible), β/γ forks;
  git as transport and storage (service-worker push), maybe reviving `peer-server`.
- Ephemeris: heavenly bodies in motion — planetary systems orbit their sun, which moves
  itself; position as a function of the timeline (big and small flames of life — the
  uniform Phlame entity tree of ADR 0012 keeps this door open).
- Open groundwork this needs from 1.0: deterministic replay (M0/M1), rules-version
  in saves, share format (M3).

## Open questions (the grill — answer over time, then ADR them)

Answered so far: rules versioning + time authority/trust → [ADR 0011](docs/decisions/0011-universe-rules-hash.md)
(universe = rules hash, everything Ω; since 2026-12 every save moves along,
[ADR 0036](docs/decisions/0036-every-save-moves-along.md)); balancing → fresh, away
from UGamela (see M2); total order / aggregate root → [ADR 0012](docs/decisions/0012-empire-owns-the-log.md)
(Empire owns the log, "everything is a Phlame" as intent, ownership changes only via
entity re-creation); Energy/Resource merge → [ADR 0004](docs/decisions/0004-resource-energy-separate.md)
revisited & confirmed (2026-07-12 discovery dry-run, the agent-worktree warm-up: merge
fights back — constructor clamp blocks composition, class-identity `isEnergy` forces a
flag; dedup-for-its-own-sake, separation stands; evidence on `agent/energy-merge`, and
the dry-run exposed that the specs never pinned negative Energy amounts directly —
being fixed as a follow-up task); timewarp semantics → [ADR 0020](docs/decisions/0020-timewarp-unobserved-window.md)
(2026-09: backdating only into the unobserved window above the empire's `lastTick`,
the server clamps to its own tick, rebase is sandbox-only, the frontier is the 1.0
checkpoint).

1. **Content location**: where do balancing/prosumption tables live long-term — code
   (`buildings.ts`) or data (`phlame-data` repo)? Must end up canonical + hashable
   (ADR 0011).
2. **Share transport**: file only, URL fragment, gist/repo push? Auth story for
   git-based sharing (PAT in browser is ugly)? Direction set 2026-07: GitHub side
   effects (repo creation is game mechanic — Phlame is open source, universes can live
   in repos) never run free-form and never from client/agent context. They go through
   a **closed verb vocabulary** on a host-owned MCP (Phorge sibling; the pattern from
   [PLAN-CONTAINERS.md](./PLAN-CONTAINERS.md) Orchestration): dedicated machine
   account/org, fine-grained token (repo write only), **no delete verb** (archive
   instead — irreversible actions stay undefined), rate-limited and idempotent naming
   (replay-safe, fits the empire log). Hard prerequisite: PLAN-CONTAINERS **O1** — a
   GitHub token next to an agent-writable verb table is an exfil channel, so this MCP
   must be host-owned from a git-clean checkout before any token exists.
3. **Tech tree shape**: answered by [ADR 0025](docs/decisions/0025-one-research-queue-for-the-empire.md).
   One research queue for the empire, paid by the planet it is ordered on, without research points.
4. **Action log compaction**: when do checkpoints truncate the log — per session, per N
   ticks, on save-share? Scoped by ADR 0020: the observed frontier is the only
   checkpoint today; an explicit persisted `sealed` tick generalizes it
   (`frontier = max(lastTick, sealed)`, same guard) — the open part is _when_ it
   advances (compaction, export, 2.0 cross-empire observation), not what it means.
   For shared universes it is an import question: from which tick may an imported
   empire's actions start, if imports are allowed at all — the import tick seals the
   single-player past (rebases included), so history from before is never rebased
   again there.
5. **Old siblings**: `phlame-server`, `phlame-ui`, `engine-ui`, `peer-server`, `proxy` —
   archive them explicitly (README note in parent) or keep any alive for 2.0?
6. **i18n scope**: de/en only for 1.0?

## Icebox (unsorted ideas, no commitment)

- Try Bun again; component tests + a playground for ResourceCalculation strategies;
  VanJS/SolidJS evaluation; drop TypeScript for the app build?;
  zod validation for persisted JSON; sqlite if the server path ever needs it.
- Stake-gated universes (2.0+, ADR 0013): a sun in certain β/γ universes requires
  holding ADA in a designated Cardano stake pool — entry cost via read-only chain
  query at universe-signature time, no tokens/NFTs. Strictly off the critical path.

- A save that exists only once (2.0+): old saves could be worth something, even traded, if the Ω
  universe never admits the same one twice. Comparing logs is not enough, because one extra harmless
  order makes a copy look different. The stronger rule is to let each **genesis** enter once: it is
  spent on entry, like an unspent output in a UTxO ledger, and whatever was played on top of it
  afterwards has no second way in. One Ω server can keep that list by itself. A chain earns its
  place only when several servers must agree on the list and none of them is trusted. Whether saves
  may be traded for value also reopens ADR 0013, which keeps chains and tokens out until 2.0.

### Design ideas for the next design round

Collected here, then drawn together in one round, before anything is built.

- **What happens when the player presses a button?** The central question of the round. Effects
  belong to it: what answers the press at once, what shows that the building has begun, and what
  shows that it is done. No effects are built before the round.
- **Night and day become two worlds.** The player keeps choosing between dark and light, and the two
  grow apart into scenarios of their own: day is solarpunk, night is cyberpunk. Scenes, emblems,
  ornaments and words can all follow. Open: whether a scenario stays a matter of the page, which can
  change at any time, or also has its own buildings and rules. In that case it belongs to the
  universe and is chosen at the start.
- **Scenes to look around in.** The moon hangs in nearly the same place on every card, so the four
  scenes look like one stage. They could be views of one landscape: the player looks around, or walks
  on, from card to card. The moon then has one place in the sky, and horizon, light and perspective
  agree with it.
- **Text on any background.** Level, name and price stand on the scene without a box, and an outline
  with a short shadow keeps them readable (`outlined` in `styles.css`). It works. A second look should
  ask whether it can be quieter and just as safe to read, over the busiest scenes, by night and by day.

## Doc upkeep

- [x] README slimmed (2026-07): roadmap → this file, history/POC learnings →
      [docs/history.md](docs/history.md), docs section points at CONTEXT.md.
- [x] `engine/README.md` shrunk to test instructions + pointers (2026-07).
- [x] Directory restructure done (2026-07): this repo is now `~/Projects/phlame`, the old
      monorepo retired to `phlame-legacy`; treasures rescued to
      [docs/artifacts/](docs/artifacts/README.md). The stale `phlame.code-workspace`
      (dead Nx paths) died with it. `engine-ui`'s console idea gets reinvented in-repo
      (console/MCP CLI) rather than dragging the old code along — see Icebox.
