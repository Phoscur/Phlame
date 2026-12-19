---
status: blocked
opened: 2026-12-19
priority: P2
blocked-by:
  - browser-keeps-the-save
  - components-show-in-a-catalog
writable:
  - .github/workflows/pages.yml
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

- **GitHub's own Pages actions deploy `master`.** No third party and no stored token: the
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

- [ ] The workflow's run on `master` is green, and the published address starts a new game: the
      address and the run are in the Outcome.
- [ ] A red static e2e stops the deploy, shown once on a branch.
- [ ] The workflow file names no owner and no repository.

The maintainer turns Pages on once, under Settings, Pages, Source: GitHub Actions.

## Outcome
