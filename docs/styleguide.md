# Styleguide

Binding rules for all UI/styling work — written for AI agents doing UI tasks as much as
for humans. Decision background: [ADR 0017](./decisions/0017-keep-tailwind-domain-tokens.md).

## Stack

- **Tailwind 4** utilities, configured in CSS via `@theme` in
  [`src/app/styles.css`](../src/app/styles.css) — there is no `tailwind.config.js`.
- No inline `style=` attributes, except for a number that is computed for one element, such as the
  beat of a card or the place of a moving part. No new CSS files: if a utility can't express it,
  add a rule to `styles.css` (and question the need first).
- Every colour has a night and a day value, so do **not** use `dark:` variants. The catalog
  switches between the two. Look at both. A part that stays dark by day sets `color-scheme: dark`.
  For that the build leaves `light-dark()` to the browser (`vite.config.ts`: Chrome 123, Firefox 120,
  Safari 17.5 or later).

## Color rules (binding)

Colours go through the tokens in `styles.css`, used as normal Tailwind utilities: `bg-panel`,
`text-muted`, `ring-edge`. The [design guide](./design-guide.md#colour) says what each one is for
and which may lie on which. There are no raw palettes: a class such as `bg-blue-800` does nothing,
and `colours.spec.ts` names it. Icons use `currentColor` or a `fill-*` token, never a hex value.

Need a new semantic color? Add it to `styles.css` with both values, and its role and pairs to the
guide. The spec asks for all of them.

## Spacing, sizing, type

- Stick to the Tailwind scale (`p-4`, `gap-2`, `text-sm`…); no arbitrary values
  (`p-[13px]`) without a very good reason.
- What stands in a planet follows the width of its column: `@4xl:`, not `lg:`.
- Extra-wide breakpoints exist: `3xl` (1920px) up to `7xl` (8K) — for the game's
  big-screen layouts.
- Monospace (`font-mono`) for resource amounts and anything that ticks.
- A theme variable needs the name Tailwind reads (`--text-sm`, `--font-weight-bold`), or its class
  silently does nothing. `styles.spec.ts` compiles the CSS and names such a class.
- Everything fits a phone: `tests/phone.spec.ts` uses every control at 390 px in both languages.

## The catalog

Look at the catalog before you add a variant. `npm start`, then open
<http://localhost:4200/catalog.html>: every custom element in every state, the icons and the
colour tokens, at preview widths of 390, 1280 and 2560 px. It calls no game route.

Without `npm install`, `npm run catalog:up` serves the same page from a container at
<http://localhost:4210/catalog.html>. Set `PHLAME_CATALOG_PORT` for another port. Ctrl+C stops it,
and `npm run catalog:down` removes it.

An edit to `styles.css`, the registry or the catalog page shows in the open page without a reload.
An edit to an element, or to anything an element imports, reloads the page by itself, because the
browser cannot define a custom element twice.

A state that needs the whole width has a link "Open as a page". There it runs as a game, with a clock
that starts when the page loads, and is saved nowhere.

What it shows comes from [`src/app/catalog.registry.tsx`](../src/app/catalog.registry.tsx). A
state draws its fixture through the same functions the game uses (`planetToJSX`,
`stockToJSX`), never a copy of their markup. A new element in
[`src/app/elements.ts`](../src/app/elements.ts) needs an entry there, or
`catalog.registry.spec.ts` goes red. A new state you design gets an entry too, so the next
restyle sees it. `tests/catalog.spec.ts` writes one screenshot per component
and width into `screenshots/`.

## Reference patterns

Copy these instead of inventing new variants.

**Entry in the side menu** (see `menu.element.tsx`, `session.element.tsx`):
`min-h-11 w-full rounded px-3 text-left hover:bg-hover`.

**Choice** (see `language.dropdown.element.tsx`): a native `select` inside its `label`, with
`min-h-11 w-full rounded border border-edge bg-panel px-2 hover:bg-hover`.

**Modal** (see `modal.element.tsx`): backdrop
`hidden fixed top-0 left-0 w-full h-full bg-veil justify-center items-center`,
panel `bg-panel text-ink p-5 rounded shadow-md w-auto max-w-sm`.

## Non-negotiables from CLAUDE.md that touch UI

- User-facing strings go through `src/app/i18n.ts` — no hardcoded text.
- Custom Elements render into light DOM (no shadow root) — that's what makes global
  Tailwind utilities work. Don't introduce `attachShadow`.
