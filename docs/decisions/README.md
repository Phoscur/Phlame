# Architecture Decision Records

Short notes on decisions that shaped this codebase — mostly recovered from readme
self-reviews, code comments and git history (recorded 2026-07). One file per decision,
kept deliberately brief: **Context** (what was the situation), **Decision** (what we do),
**Consequences** (what follows from it).

Statuses: `accepted` — in effect; `revisit` — in effect, but questioned regularly;
`superseded by XXXX` — replaced.

New decisions: copy the format, take the next number, link it from this index.
Reversing a decision gets a _new_ ADR that supersedes the old one — don't rewrite history.

## Index

- [0001 — No frontend framework - no React just Hono JSX](0001-no-frontend-framework-no-react-just-hono-jsx.md) `accepted`
- [0002 — Lazy realtime economy](0002-lazy-realtime-economy.md) `accepted`
- [0003 — Integer (int32) resource arithmetic](0003-int32-resource-arithmetic.md) `accepted`
- [0004 — Resource and Energy stay separate classes](0004-resource-energy-separate.md) `revisit`
- [0005 — Immutable value objects, no inheritance](0005-immutable-value-objects.md) `accepted`
- [0006 — Drop Nx](0006-drop-nx.md) `accepted`
- [0007 — No GraphQL](0007-no-graphql.md) `accepted`
- [0008 — File-based JSON persistence (interim)](0008-file-based-persistence.md) `revisit`
- [0009 — Event-sourced actions](0009-event-sourced-actions.md) `accepted`
- [0010 — Static-first deployment, shareable saves](0010-static-first-deployment.md) `accepted`
- [0011 — Universe identity = Phingerprint, Ω-first trust](0011-universe-rules-hash.md) `accepted`
- [0012 — Empire owns the action log ("everything is a Phlame")](0012-empire-owns-the-log.md) `accepted`
- [0013 — Stays open source (AGPL), monetization deferred](0013-open-source-monetization-deferred.md) `accepted`
- [0014 — Rules as data (lift the engine statics)](0014-rules-as-data.md) `accepted`
- [0015 — Phormula descriptors, Building becomes pure state](0015-phormula-descriptors-pure-building.md) `accepted`
- [0016 — Building → Phelopment](0016-phelopment-rename.md) `accepted`
- [0017 — Keep Tailwind 4, style via domain tokens](0017-keep-tailwind-domain-tokens.md) `accepted`
- [0018 — Actions and consequences are separate logs](0018-actions-and-consequences.md) `accepted`
- [0019 — Entity ids are strings](0019-string-ids.md) `accepted`
- [0020 — Timewarp: backdating into the unobserved window](0020-timewarp-unobserved-window.md) `accepted`
- [0021 — The engine knows the universe, the app says which one](0021-engine-knows-the-universe.md) `accepted`
- [0022 — Saves are handed over between tabs](0022-saves-are-handed-over-between-tabs.md) `accepted`
- [0023 — Saves move along when the rules only add](0023-saves-move-along-when-rules-add.md) `accepted`
- [0024 — The highest level is a rule](0024-the-highest-level-is-a-rule.md) `accepted`
- [0025 — One research queue for the empire, paid by a planet](0025-one-research-queue-for-the-empire.md) `accepted`
- [0026 — The empire researches as a Phlame of its own](0026-the-empire-researches-as-a-phlame.md) `accepted`
- [0027 — What builds faster is a rule](0027-what-builds-faster-is-a-rule.md) `accepted`
- [0028 — A laboratory shortens research](0028-a-laboratory-shortens-research.md) `accepted`
- [0029 — The player sets the output](0029-the-player-sets-the-output.md) `accepted`
- [0030 — Planets know what the empire knows](0030-planets-know-what-the-empire-knows.md) `accepted`
- [0031 — Technologies that work everywhere](0031-technologies-that-work-everywhere.md) `accepted`
- [0032 — The numbers of the original](0032-the-numbers-of-the-original.md) `accepted`
- [0033 — A planet has the name the player gives it](0033-a-planet-has-the-name-the-player-gives-it.md) `accepted`
- [0034 — A colony is founded by command](0034-a-colony-is-founded-by-command.md) `accepted`
- [0035 — A planet is given a name by its id](0035-a-planet-is-given-a-name-by-its-id.md) `accepted`
- [0036 — Every save moves along](0036-every-save-moves-along.md) `accepted`
- [0037 — Every planet starts as in the original](0037-every-planet-starts-as-in-the-original.md) `accepted`
