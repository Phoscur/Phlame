# @phlame/engine — Context

Pure, dependency-free TypeScript domain library for the Phlame game economy. Runs on client
and server alike. It models resource flows between phelopments (buildings/tech) and can fast-forward the whole
economy any number of game ticks in one call — the foundation of the "lazy realtime" design:
nothing is simulated in the background, state is recalculated from the last known tick.

Grown carefully since 2020 with near-complete unit test coverage (`*.spec.ts` next to every
module). Vitest, environment: node. Consumed by the app via tsconfig path alias
`@phlame/engine` -> `src/index.ts`.

See also: [../docs/tick-flow.md](../docs/tick-flow.md) (the tick loop with diagrams),
[../docs/glossary.md](../docs/glossary.md), [../docs/decisions/](../docs/decisions/README.md)
(ADRs 0002–0005 cover this library's core choices).

## Design principles

- **Immutable value objects**: every operation (`add`, `subtract`, `times`, `tick`, `upgraded`,
  ...) returns a NEW instance; subclass-friendly via a protected `new(...)` factory method.
  Entities (`Phlame`, `Empire`) are the only mutable-ish objects (they swap their economy).
- **Integer arithmetic**: amounts are int32 (`amount | 0` — fast in v8, avoids float drift);
  negative results clamp to zero; `Infinity` is allowed and explicitly guarded around the
  int32 cast (see `Resource.infinite` / `checkInfinity`).
- **Types as generics**: `ResourceIdentifier` / `PhelopmentIdentifier` are string(/number)
  unions supplied by the consumer (the app defines metallic/crystalline/liquid/energy).
- **Rules as data** (ADR 0014/0015): types, tuning constants, phelopment requirements and
  formulas live in the `Phormulae` value object (`lib/Phormulae.ts` — a universe's formula
  collection). Formulas are kind-discriminated `Phormula` descriptors (`lib/Phormula.ts`:
  `zero`, `polynomial` = `k·lvl·lvl^exp`, `compound` = `k·lvl·base^lvl`) — data, not functions, so they hash. A universe's
  identity is its **Phingerprint** (`Phormulae.phingerprint`, `lib/Phingerprint.ts`: FNV-1a
  over canonical key-sorted JSON — ADR 0011). Phormulae stays runtime-import-free
  (the rule document must not import its interpreter); the Economy interprets it.
  **Rules are injected explicitly**: every `Economy` takes its Phormulae as a constructor
  argument — there is no global (`Phormulae.current` and the old `Resource.types`/
  `Energy.types` statics are gone, ADR 0014). Configuration (`src/app/engine`, engine
  `examples.ts`) builds a Phormulae and passes it in. The engine barrel deliberately does
  NOT export `lib/examples` (fixture types stay out of production; regression-tested).
- Everything is JSON round-trippable: `toJSON()` on each layer, revival is the consumer's
  job (the app's `EngineFactory`). `toString()` everywhere for debugging/console UI.

## Core model (src/lib)

Resource layer (`src/lib/resources/`), composed bottom-up:

- **Resource / Energy** — typed integer amount with compare/add/subtract/times.
  Energy is a separate class (not stored, only balanced); `isEnergy` distinguishes them.
  TODO note in code: merging them into one abstract class is still debated.
- **ResourceCollection / ResourceProcessCollection** — typed maps of the above with
  collection-wide arithmetic.
- **ResourceProcess** — a rate (per tick, rounded to int) toward a limit; knows `endsIn`
  (ticks until the limit is hit) and `after(t)`.
- **Stock** — a ResourceCollection with optional min/max bounds; `store`/`fetch`,
  `getUnfetchable`, limit-aware.
- **Prosumer** — producer+consumer: a set of ResourceProcesses with a speed (0–100%).
- **ResourceCalculation / EnergyCalculation** — the solvers. `validFor` says how many ticks
  the current rates hold; `calculate(t)` advances the stock. EnergyCalculation additionally
  rebalances production when energy is short: `balanceFactor ** 1.1` degrades output.

Game layer (`src/lib/`):

- **Phelopment** — pure state: type + level + speed, exactly its JSON (ADR 0015/0016 —
  the engine name for what a player sees as a building/tech/module); costs, build times
  and prosumption are computed by the Economy from the Phormulae
  (**PhelopmentRequirement**: `costs * costFactor^level` plus dependency list;
  build time = cost sum without what is `untimedToBuild` / `buildTimeDivisor` / what `buildSpeed`
  gives for the factories that stand, ADR 0027).
- **Economy** — Stock + Phelopments + its Phormulae, which it interprets
  (`prosumes(phelopment)`, `estimate(type, grade)`: cost, duration and wait); `tick(cycles)` loops: advance
  while rates stay valid, then apply `recalculationStrategy` (halt phelopments whose
  consumption can't be met — sets their speed to 0) and continue. The player's `regulate` command sets a
  speed again (ADR 0029).
- **Phlame** — a planet entity: id + Economy + its projected command queue + the
  consequence echo log. `update(tick)` fast-forwards the economy while working the FIFO
  build queue (Wartefunktion: wait until affordable, fetch the cost, build, apply) —
  state transitions are appended as echoes (`${actionId}:started/:completed`, ADR 0018),
  the commands themselves are never touched. `queue` simulates the open commands ahead, and
  `forecast(type, grade)` does it with one more behind them.
- **Research** — `Empire.research`, a Phlame whose phelopments are the technologies. Its orders are
  paid from the stock of the planet they name (ADR 0026). It and the planets are one **crew**: one loop
  (`play` in `Phlame.ts`) moves them all from event to event, and `queue` plays the same loop ahead on
  copies.
- **Empire** — the aggregate root (ADR 0012): owns the trusted command log
  (`enqueue` appends a `LogEntryJSON` in `(tick, seq)` order and projects Actions into
  the concerned entities), `update(tick)` drives the shared timeline, and
  `applyLog(entries, tick)` replays — `replay(genesis, log)` ≡ incremental play is the
  standing invariant (see `EmpireLog.ts` for the save schema).
  `command(planetId, command, now)` is the way in for players: it clamps to `now` and builds or
  cancels; a refusal is a `CommandRefused` (`Command.ts`). It takes no level below 0: neither by
  a downgrade nor by cancelling the upgrade that a later downgrade needs. `replayedWith(entry, earlier)` answers
  the present empire had the entry been known at its tick, played again from an earlier state.
- **Universe** — the Phormulae plus what a newborn planet starts with (ADR 0021): writes a
  `genesis`, gives `birth` from one, assembles a `save`, tells whether a save or genesis is its own
  (`owns`) and proves that a snapshot is the replay of its log (`prove`). The app creates its own in
  `src/app/engine/universe.ts`.
- **examples.ts** — shared fixtures for tests and app defaults (`emptyStock`, `phelopments`).

## Commands

- `npm test` (here) — vitest watch; `npm run test-engine` from the parent
- `npm run tsc` — typecheck against tsconfig.lib.json
- Build (rarely needed, app imports source directly): vite lib build -> `../dist/engine`

## Known warts / open TODOs (from code comments & readme)

- Resource vs Energy code duplication (deliberately unmerged so far; inheritance avoided).
- Typecasts in `ResourceProcess.add` and `Economy.prosumes` lookups marked "TODO fix".
- `Action`/consequence handling in `Phlame.recent`/`update` not implemented yet.
- `Economy.name` may become a seed/ID; `ID = string | number` should probably settle on string.
- Wish list: `as const` instead of enums, less OO/generics weight, maybe BigInt/WASM for
  overflow-safe math.
