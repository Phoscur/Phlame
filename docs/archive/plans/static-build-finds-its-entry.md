---
status: landed
opened: 2026-12-19
closed: 2026-12-22
priority: P1
writable:
  - index.template.html
  - src/app/index.html
  - src/server.ts
  - src/app/planet.element.tsx
  - src/app/styles.css
  - vite.config.ts
  - package.json
  - .github/workflows/testCoverage.yml
  - PLAN.md
  - docs/plans/static-build-finds-its-entry.md
  - docs/archive/plans/static-build-finds-its-entry.md
  - docs/plans/browser-keeps-the-save.md
---

# `npm run build` succeeds, and CI runs it

## Problem

`npm run build` fails at once (read on 2026-12-19 at `3d4abef`):

```
[UNRESOLVED_ENTRY] Cannot resolve entry module src/app/index.html.
```

The Vite root is `src/app`, and the page frame is `index.template.html` in the repository root,
which only the development branch of `src/server.ts` reads. The production branch reads
`dist/phlame/index.html`, which no build has written, so `npm run preview` cannot start from a
fresh clone either. No CI job runs the build, so this stayed invisible.

PLAN.md carries it as an open Toolchain item. Every step towards static hosting
([ADR 0010](../../decisions/0010-static-first-deployment.md)) waits for it.

## Decisions

- **One frame, not two.** Development and build read the same HTML file. Where it lives is the
  implementer's choice. A second copy is not.
- **The build works under a sub-path.** GitHub Pages serves a project at `/<repo>/`. Today
  `<base href="/">`, `/styles.css`, `/main.ts`, `/favicon.ico` and the planet image's
  `url('/dall-e-planet.png')` all assume the host's root. The base is a build option and stays
  `/` by default.

## Scope

**In:**

- A green `npm run build`, with the stylesheet, script and planet image in its output.
- `NODE_ENV=production npm run preview` serving that output.
- A build step in the existing "Test & Typecheck" job, so no required check is renamed.

**Out:**

- Playing without a server: [browser-keeps-the-save](../../plans/browser-keeps-the-save.md).
- Publishing the result: [pages-serves-the-game](../../plans/pages-serves-the-game.md).

## Acceptance

- [x] `npm run build` exits 0 from a fresh clone after `npm ci`, locally and in CI.
- [x] `NODE_ENV=production npm run preview` answers `/` with the game and its stylesheet.
- [x] A build with the base set to `/Phlame/` holds no asset reference that starts at the host's
      root: a `grep` over the output, quoted in the Outcome.
- [x] `npm run e2e` still passes on the development server.

## Outcome

Landed in one pull request, `src/app/index.html` is the one page frame: the dev server reads it,
and Vite builds from it. `<base href="/">` went, because every link in the frame is absolute
already. The output lands in `dist/phlame` at the repository root (it would have gone to
`src/app/dist`), and the production server now also serves the favicon and the planet image.

Two faults surfaced only once the build worked. The production preview failed every page with
`React is not defined`: tsx read the root `tsconfig.json`, which includes no file, so the server's
JSX fell back to the classic transform. The preview now runs under `tsconfig.app.json`. Its port
was fixed at 4000, which another service held on the machine where this was written, so it now
reads `PORT`.

CI proves all four boxes in "Test & Typecheck": a build with `--base /Phlame/` followed by

```
grep -rnoE '(src|href)="/[^P]|url\(/[^P]' dist/phlame
```

which finds nothing (every reference starts with `/Phlame/`, the planet image as
`url(/Phlame/dall-e-planet.png)`), then the normal build, then the production preview answering
`/` with the game, its stylesheet, the favicon and the planet image. e2e passed on the
development server.

Left: the base is a CLI flag (`vp build --base /Phlame/`); publishing picks it up in
[pages-serves-the-game](../../plans/pages-serves-the-game.md).
