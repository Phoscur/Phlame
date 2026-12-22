---
status: open
opened: 2026-12-22
priority: P3
writable:
  - src/app/modal.element.tsx
  - src/app/modal.element.spec.ts
  - src/app/catalog.registry.tsx
  - src/app/catalog.tsx
  - tests/catalog.spec.ts
  - docs/plans/modal-opens-before-it-connects.md
---

# A modal may be opened before it is on the page

## Problem

`ModalElement` throws when its `open` attribute is set before the element is connected:
`attributeChangedCallback` reaches for the backdrop, which `connectedCallback` creates. The
catalog works around it. Its open-modal state carries `data-catalog-open`
(`openedOnceConnected` in `src/app/catalog.registry.tsx`) and sets `open` only after the render.
Any other code that builds a modal already open hits the same throw.

## Decisions

- An element created with `open` renders open once it connects. Before that, the attribute is
  only remembered.
- The catalog then sets `open` like any other attribute, and its workaround goes.

## Scope

**In:** the guard in `modal.element.tsx`, a spec that creates an open modal before connecting it,
and removing `openedOnceConnected` from the catalog.

**Out:** any change to how the modal looks.

## Acceptance

- [ ] A spec creates `app-modal` with `open`, connects it, and finds it open; without the guard the
      spec throws.
- [ ] The catalog has no `data-catalog-open` left, and `tests/catalog.spec.ts` still passes.

## Outcome
