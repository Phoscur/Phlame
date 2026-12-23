---
status: landed
opened: 2026-12-23
priority: P1
writable:
  - src/app/app.element.tsx
  - src/app/catalog.registry.spec.ts
  - src/app/catalog.registry.tsx
  - src/app/elements.ts
  - src/app/i18n.ts
  - src/app/planet.element.spec.tsx
  - src/app/planet.element.tsx
  - src/app/resources.element.spec.tsx
  - src/app/resources.element.tsx
  - src/app/styles.css
  - src/app/styles.spec.ts
  - src/app/tick/percent.element.tsx
  - src/app/tick/slider.element.tsx
  - src/app/tick/tick.element.tsx
  - tests/phone.spec.ts
  - tests/static.spec.ts
  - docs/styleguide.md
  - docs/archive/plans/phone-reaches-every-control.md
  - PLAN.md
---

# A phone reaches every control

## Problem

Before the game gets a new look, these are broken in the one it has:

- At 390 px the header (`app.element.tsx`) runs out of the left edge, where a page does not scroll.
  The Session menu, the language menu and the slider cannot be reached, so a phone player cannot
  export a save.
- The tick under the slider is nearly black on dark blue wherever the system does not ask for dark
  colours: `text-gray-900 dark:text-white` in `slider.element.tsx`.
- A build that has started offers "Cancel", which the engine refuses.
- `styles.css` names its theme variables as the Tailwind 4 alpha did (`--font-size-*`). The released
  version reads other names, so `text-sm`, `font-bold`, `font-mono`, `max-w-sm` and the like do
  nothing.
- `10.000K` is ten thousand, and reads as ten million to anyone who groups digits with a point.
- Two buttons beside a building leave "Met…" of its name on a phone.

## Decisions

- An amount below a million is written out and grouped as its language does it: `10,000` and
  `10.000`. From a million on it keeps its short form, with the decimal sign of the language.
- Classes that start to work keep their effect where it helps, on headings, buttons and amounts.
  The two ticks and the percentage would have grown to 36 px, so their size classes go instead.
- No new look. That is a direction still to be chosen.

## Scope

**In:** the six repairs above, and the specs that keep them.

**Out:** one formatter for amounts, rates and ticks; cost, build time and what is missing; the
wording of the time control ("PlayPause" is not translated). They belong to the design guide's
later slices.

## Acceptance

- [x] `tests/phone.spec.ts` at 390 px, in English and German: opens the Session menu, exports a
      save, opens and cancels the logout question, switches the language, moves the slider, and
      finds nothing beyond the edge and no sideways scrolling.
- [x] The same spec finds whole building names, and "Cancel" on the waiting build only.
- [x] `src/app/styles.spec.ts` compiles `styles.css` and finds no size, weight or font class in the
      markup without an effect, and no `dark:` variant.
- [x] `src/app/resources.element.spec.tsx` reads amounts in both languages.
- [x] For the reviewer: the game page at 390 and 1280 px, with one build running and one waiting.

## Outcome

On a narrow screen the header wraps: clock and tick, then the two menus, then the slider over the
whole width. A menu opens in the flow and pushes the page down. From 1024 px on it is one row, as
before. A building's buttons move below its name when there is no room beside it.

`styles.css` uses the names of the released Tailwind, and has the font weights it lacked. The
catalog's "queue building" state now shows a build that has started beside one that waits.

Found on the way: amounts were written in English on a German page after the first tick.
`debug-ctx` was defined before `app-root`, so all elements inside it looked for the language past
`app-root`, and `ph-resource` asked before it was connected. `app-root` is defined first now, and
`ph-resource` waits until it is connected.

For the next slice: `w-30` on the menu buttons still does nothing, because the spacing scale has no 30. The styles spec looks at type and maximum width only.
