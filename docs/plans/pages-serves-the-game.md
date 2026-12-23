---
status: open
opened: 2026-12-19
priority: P2
writable:
  - .github/workflows/pages.yml
  - vite.config.ts
  - src/app/main.ts
  - playwright.config.ts
  - tests/static.spec.ts
  - README.md
  - CONTRIBUTING.md
  - PLAN.md
  - docs/plans/pages-serves-the-game.md
---

# GitHub Pages serves the game, and a fork serves its own

## Problem

Phlame is public and AGPL, and nobody can play it without cloning it and starting a server. The
repository has no Pages site (the API answered 404 on 2026-12-19) and no homepage link.

A fork is also the 2.0 idea of a universe of its own: the rules are data, and their hash is the
universe's identity ([ADR 0011](../decisions/0011-universe-rules-hash.md)). A fork that cannot be
opened in a browser is no universe yet.

## Decisions

- **GitHub's own Pages actions deploy `main`.** No third party and no stored token: the
  workflow's short-lived identity is enough.
- **The base path comes from the repository's name**, so the same workflow works in a fork
  without an edit.
- **The catalog ships beside the game**, at `catalog.html`, so a restyle can be looked at without
  a checkout.

## Scope

**In:**

- The workflow: build with the base path, run the static e2e on that output, then deploy it.
- A play link at the top of the README, and three lines on how a fork gets its own site.

**Out:**

- A domain of its own. That is the maintainer's decision and changes nothing here.
- A save moving between two universes. ADR 0011 leaves that until after 1.0.

## Acceptance

- [ ] The workflow's run on `main` is green, and the published address starts a new game: the
      address and the run are in the Outcome.
- [x] A red static e2e stops the deploy, shown once on a branch.
- [x] The workflow file names no owner and no repository.

The maintainer turns Pages on once, under Settings, Pages, Source: GitHub Actions.

## Outcome

Built, not yet live. **What is left**, all of it after the merge:

1. The maintainer sets Settings, Pages, Source to GitHub Actions. Until then the deploy job on
   `main` is red. Switched on later, the "Pages" workflow is run once by hand on `main`.
2. Somebody opens <https://phoscur.github.io/Phlame/> and starts a new game.
3. The address and the run go in here, the first box and the PLAN.md box are ticked, and the
   ticket moves to the archive.

What is there now: `.github/workflows/pages.yml` plays the static game in three browsers and
uploads that same `dist/static`, without a second build. Pull requests play it too, without the
upload. The deploy is a job of its own that needs the first one, runs on `main` only and alone may
write to Pages.

The base path is `/<repository>/`, or `/` for a repository named `<owner>.github.io`. It comes
from the repository's name and not from `actions/configure-pages`, because that action fails
while Pages is off and would turn every pull request red. A project with a domain of its own
would need `/`, which this does not handle.

`playwright.config.ts` and `tests/static.spec.ts` had the path `/Phlame/` written in. They read
`STATIC_BASE` now, which added them to `writable`. `vite.config.ts` builds `catalog.html` as a
second page, and the static spec opens it.

After a deploy a cached page can ask for scripts that no longer exist, and would stay blank.
`vite.config.ts` puts a hint into the page that shows after three seconds and asks for a reload.
The game removes it when it starts, which added `src/app/main.ts` to `writable`.

On GitHub Pages the catalog's Upgrade button posts to an address that is not there. It is for
looking, not for playing.

Proven on a throwaway branch, deleted since, where the deploy job only echoed and ran on that
branch instead of `main`:

- [green](https://github.com/Phoscur/Phlame/actions/runs/51324796657): the stand-in deploy ran.
  The repository posed as `<owner>.github.io`, so all 15 tests played at `/`.
- [red](https://github.com/Phoscur/Phlame/actions/runs/51324831280): with the catalog taken out
  of the build the spec failed in all three browsers, and the stand-in deploy was skipped.
