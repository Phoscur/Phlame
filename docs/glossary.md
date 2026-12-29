# Glossary

Phlame's domain language, one line each. German loanwords are intentional.

## Time

- **Zeitgeber** — "time-giver": the clock service emitting game ticks as Signals; runs on server and client. (`src/app/signals/zeitgeber.ts`)
- **Zeit** — a `{ tick, timeMS }` snapshot; also what gets persisted to `data/zeit.json`.
- **Zeitgeist** — the Zeitgeber's private bundle of Signal states (tick, timeMS, iteration, hold).
- **Tick** — the game's time unit; default 10s wall time (`msPerTick`). All rates are per tick.
- **Iteration** — the Zeitgeber's inner heartbeat (~334ms) used for smooth UI (progress toward next tick), not for game logic.
- **hold / Zeitleiste** — freezing the Zeitgeber at a chosen tick for time-travel debugging and for ordering into the past; UI: TickSlider with play/pause. The label moves, the state does not (ADR 0020).
- **o.d.** — "overdue": ticks elapsed between last persisted Zeit and now, caught up at startup (log shorthand).
- **lazy realtime** — nothing simulates in the background; state fast-forwards from `lastTick` on demand (ADR 0002).
- **frontier** — the observed frontier: an empire's `lastTick`, below which nothing can be ordered anymore. Client-side tracked as `EmpireService.frontier` (the loaded snapshot's tick, then the last ordered tick).
- **timewarp / backdating** — ordering at a tick between the frontier and now, the unobserved window (ADR 0020). The sandbox goes further and _rebases_: re-derives the state from genesis with a command slotted into the past.

## Economy (engine library)

- **Resource** — immutable integer amount of a type (metallic, crystalline, liquid...); clamps at zero.
- **Energy** — like Resource but never stored, only balanced per tick; may go negative (deficit). (ADR 0004)
- **Stock** — a resource collection with optional min/max limits; `store`/`fetch` respect them.
- **ResourceProcess** — a per-tick rate toward a limit; knows when it `endsIn`.
- **Prosumer** — producer+consumer in one: a building's set of ResourceProcesses running at a speed (0–100%).
- **Prosumption** — a Prosumer's combined production/consumption rates (the lookup maps building level → rate).
- **ResourceCalculation / EnergyCalculation** — the solvers; advance a Stock through time, EnergyCalculation adds energy balancing on top.
- **validFor** — how many ticks the current rates stay valid before some limit is hit; segment boundary of the tick loop.
- **balanceFactor** — production degradation factor on energy deficit (`** 1.1` exponent); UI shows "Degraded to N%".
- **recalculation strategy** — what happens at a segment boundary: buildings with unmeetable consumption are halted (speed 0), until the player sets them again (ADR 0029).
- **Phormula** — a single game formula as data: kind-discriminated descriptor (`zero`, `polynomial` = `k·lvl·lvl^exp`), evaluated via `at(level)` (ADR 0015). Functions don't hash; Phormulae do.
- **Phormulae** — a universe's formula collection (plural of Phormula): the game rules as data (type registries, tuning constants, requirements, prosumption Phormulae — ADR 0014/0015); its canonical JSON is hashed into the universe **Phingerprint** (ADR 0011). Injected explicitly into every Economy — no global.
- **Estimate** — what one up- or downgrade costs, how long it builds and how long the stock needs until it is affordable (`Economy.estimate`); a forecast, never stored. "Quote" is kept free for the prices of a later trade.
- **Phelopment** — the engine name (ADR 0016) for a leveled prosuming capability of a Phlame: pure state (type + level + speed, exactly its JSON, ADR 0015); the Economy computes its costs, build times and Prosumer from the Phormulae. On a planet the player sees it as a _building_, on an empire as _tech/research_, later on a fleet as a _module_ — the real words live in i18n, not the engine.
- **PhelopmentRequirement** — costs (`base * costFactor^level`), build time and the highest level for up/downgrades (ADR 0024), and dependencies: the levels of other phelopments that a command for an upgrade is refused without. A replay does not ask for them.
- **Ph naming convention** — Ph replaces an F or V sound: Phlame←flame, Phormulae←formulae, Phelopment←de**v**elopment, Phingerprint←fingerprint, Phanx←thanks (ADR 0016).
- **tumbles, salties, blubbs** — nonsense resource types used as fixtures in engine unit tests (no game meaning).

## World & entities

- **Phlame** — (1) the project/game, (2) `@phlame/engine`, (3) _the_ entity class: a planet with id, Economy, actions and lastTick. Context decides.
- **Empire** — a player's collection of Phlames; the unit that gets persisted per session.
- **Research** — the technologies of an empire and their queue: a Phlame with the id of the empire and an empty stock (`Empire.research`, ADR 0026). A planet orders a research and pays for it.
- **Economy** — Stock + Buildings of one Phlame; owns the tick fast-forward loop.
- **Action / Consequence** — two separate append-only logs (ADR 0018): `actions[]` are the trusted, immutable _commands_ (hashed, shared, verified); `consequences[]` are the _verifiable echo_ — deterministically produced by `update()` (started/completed, correlated via `actionId`), never believed by a verifier, always recomputable. Replay regenerating the same consequences is the standing invariant check.
- **Command** — what a player asks of one planet: upgrade, downgrade or cancel (`Command` in the engine). `Empire.command` appends it to the log or throws a `CommandRefused`; its _Action_ is the projection in the planet's queue.
- **Wartefunktion** — the 2008 queue semantics (docs/history.md): players queue builds regardless of current resources; the queue waits until each becomes affordable, fetches the cost, then builds.
- **Empire log** — the one totally ordered action log per Empire (`(tick, seq)`, `concerns: ID[]` tags); source of truth under event sourcing (ADR 0012).
- **Sandbox** — a game without a player's session: one empire whose time only moves when told, played from the console or by an agent over MCP (`tools/sandbox/`). It may rebase. The MCP tools call it a session. The switch **Sandbox** in the browser's menu is something smaller: it shows the time slider of the player's own game, where the deployment offers it (`VITE_SANDBOX`). Both sandboxes start rich, in a universe of their own (`sandboxUniverse`).
- **Session / sid** — 8-char nanoid cookie identifying a saved `{ sid, zeit, empire }` snapshot in `data/session/`.

## Universe (vision, 2.0+)

- **Universe** — a rule set together with the birth every empire in it starts from (ADR 0021, `Universe` in the engine).
- **Phingerprint** — a universe's identity: the content hash (canonical JSON, FNV-1a) of its Phormulae and of what a planet starts with (ADR 0011/0021, `Universe.phingerprint`). Same rules and start → same Phingerprint; any rule change → a new universe.
- **Move** — take a save from other rules into the present universe. Where its log does not lead to the same snapshot, every command is given again as soon as the rules let it (ADR 0023/0036, `Universe.move`).
- **Migration modal** — shows the player what a move changes, and stores nothing until they play on (`app-migration-modal`).
- **Adopt** — move a save without asking the player and without a word on what changed (`Universe.adopt`).
- **Sigil** — deferred/reserved: an _immutable_ universe handle (origin/lineage reference, or a short stable prefix of the genesis Phingerprint) for when a universe evolves its rules yet stays "the same" (ADR 0011).
- **α (alpha) universe** — every (git) repo is its own universe.
- **Ω (omega) universe** — accepts all compatible worlds/empires, even pre-cheated ones.
- **β/γ universes** — more serious or distantly forked variants.
- **Ephemeris** — long-term idea: trajectories of heavenly bodies over time; even planetary systems orbit a moving sun — a question of the timeline.
- **UGamela** — the 2008 OpenSource PHP browser game this project descends from.
