# Contributing to Phlame

Thanks for your interest! Phlame is a spare-time passion project under
[AGPLv3](./license.md) — it requires forking publicly anyways, so start with a fork.

## Before you start

- **Open an issue first** before creating a pull request.
- Read [CONTEXT.md](./CONTEXT.md) (architecture tour) and skim
  [PLAN.md](./PLAN.md) — it lists milestones and open questions, and is the best
  place to find something to work on. Items that are ready to build are written up
  as tickets in [docs/plans/](./docs/plans/README.md), each scoped to one PR.
- Check [docs/decisions/](./docs/decisions/README.md) before proposing structural
  changes — most "why don't you just..." questions are answered there.
  New decisions of consequence get a new ADR, agreed in the issue first.

## Ground rules

- **No React** — and no framework at all. `.tsx` is Hono JSX on the server, pure
  Custom Elements + Signals on the client ([ADR 0001](./docs/decisions/0001-no-frontend-framework-no-react-just-hono-jsx.md)).
  If we ever adopt one it's SolidJS or VanJS.
- **The engine stays pure**: `engine/src` imports nothing from the app, node, or any
  package. Value objects are immutable, amounts are int32 (don't "fix" the `| 0` casts —
  [ADR 0003](./docs/decisions/0003-int32-resource-arithmetic.md)/[0005](./docs/decisions/0005-immutable-value-objects.md)).
  Every engine module keeps its `*.spec.ts` sibling green and covering new behavior.
- User-facing strings go through `src/app/i18n.ts`, not hardcoded.
- Match existing style; formatting via oxfmt (`npx vp fmt`), linting via oxlint —
  `npm run lint` checks both.
- Update the docs you invalidate (CONTEXT.md, PLAN.md, glossary) in the same PR.
- **Prepare the review, not only the change.** Tests prove that a change works; a reviewer
  still has to judge whether it is right. A change to the rules ends with a small match: the same
  build lists before and after, as a table.
- **A change to what a player sees carries its pictures.** A pull request that adds or changes
  anything on the screen ends with a **Look here** section: pictures of the changed screen in the
  state that matters, in the description itself, and one line on what to look at. Show the phone
  and the wide screen when both change, and the old picture beside the new one when something looks
  different than before. Playwright takes them (`tests/screenshot.spec.ts`). Drop them into the
  description on GitHub, or let `npm run pictures -- <topic> <picture.png>...` put them on the
  branch `pictures` and print the Markdown.
- **CI takes the standard pictures.** Every pull request's "Playwright Tests" run uploads the
  game page by day and by night, every component of the catalog at three widths and the open modal
  as the artifact `screens`, linked in the run's job summary. Your Look here section can point there
  when one of them shows the change.

## Developing

```
npm install
npm start            # dev server at http://localhost:4200
npx vitest           # app unit tests (watch)
npm run test-engine  # engine library tests (watch)
npm run tsc && npm run lint
npm run e2e          # Playwright (or: npm run ci)
npm run catalog:up   # component catalog with hot reload, in Docker: no npm install needed
```

The sandbox is a switch in the menu that shows the time slider. A game offers it only where the
environment says `VITE_SANDBOX=on` (`src/app/sandbox.ts`), and that goes for `npm start` too. Set it
for `npm run build:static`, which builds it in, or for the server process. Such a game also starts
with 10,000 of each resource instead of the little that a player gets.

## Commits & sign-off (DCO)

Keep commits small and focussed, titled with a capitalised verb in imperative
(`Add`, `Fix`, `Change`, `Refactor`, ...).

All contributions must be signed off under the
[Developer Certificate of Origin](https://developercertificate.org/):

```
git commit -s
```

The `Signed-off-by:` line certifies that you wrote the change (or otherwise have the
right to submit it) and that you contribute it under the project's AGPLv3 license.

Every pull request is checked for it: each commit needs the line with the name and address of its
author. Forgotten? `git commit --amend -s --no-edit` signs the last commit,
`git rebase --signoff main` all of them. Merge commits are not checked.
