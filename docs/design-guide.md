# Design guide

How Phlame looks and speaks. This guide holds only what is settled. How to work on the styles,
with Tailwind, the catalog and the specs, is in the [styleguide](./styleguide.md).

## Principles

1. **Show the next decision.** What it costs, what is missing, how long it takes, what it brings.
2. **Time is part of every number.** An amount comes with its rate, a build with its end.
3. **The future is known, so say it.** The rules are deterministic. A forecast holds as long as
   nobody gives another order, and it says so.
4. **Colour names a resource or a role.** A state also has a word, so nobody needs to see the colour.
5. **Nothing moves without a reason in the game.**
6. **The phone shows everything the desktop shows.**

## Colour

Night is the default, day is for bright surroundings. The player chooses one of them, or what the
system says, in the language menu. The browser keeps the choice; a save does not hold it. Both show the same game: every colour has
one name and two values, and the markup only knows the name. The values are in
[`styles.css`](../src/app/styles.css) and nowhere else. The [catalog](./styleguide.md#the-catalog)
shows them all.

### Tokens

| Token              | Role                                                       |
| ------------------ | ---------------------------------------------------------- |
| `ground`           | the page                                                   |
| `panel`            | what lies on the page: a row, a menu, a dialog             |
| `queue`            | the build queue and the orders waiting in it               |
| `paid`             | the order that is paid for and running, a notice           |
| `hover`            | a control under the pointer                                |
| `veil`             | dims the page behind a dialog                              |
| `ink`              | text                                                       |
| `muted`            | secondary text                                             |
| `rule`             | a line that only divides                                   |
| `edge`             | the outline of a control                                   |
| `action`           | the label of a control, the fill of the most important one |
| `on-action`        | text on a filled control                                   |
| `accent`           | what is happening now: the running order, its progress     |
| `short`            | what is missing, and how long until it is there            |
| `focus`            | the ring around the control the keyboard is on             |
| `metallic`         | metal                                                      |
| `crystalline`      | crystal                                                    |
| `liquid`           | liquid                                                     |
| `energy`           | energy                                                     |
| `on-picture`       | text on the picture of the planet, which is always dark    |
| `on-picture-muted` | secondary text on that picture                             |

`rule` is too faint for anything a player has to see. A control gets `edge`.

### Allowed pairs

Text needs a contrast of 4.5:1, a glyph or an outline 3:1 (WCAG AA). `colours.spec.ts` reads this
table and computes each pair by night and by day. A pair that is not here is not used.

| In front                                      | Behind                                      | At least |
| --------------------------------------------- | ------------------------------------------- | -------- |
| `ink`, `muted`                                | `ground`, `panel`, `queue`, `paid`, `hover` | 4.5:1    |
| `action`                                      | `ground`, `panel`, `queue`, `paid`, `hover` | 4.5:1    |
| `accent`, `short`                             | `ground`, `panel`, `queue`, `paid`          | 4.5:1    |
| `metallic`, `crystalline`, `liquid`, `energy` | `ground`, `panel`, `queue`, `paid`          | 4.5:1    |
| `on-action`                                   | `action`                                    | 4.5:1    |
| `edge`                                        | `ground`, `panel`, `queue`, `paid`          | 3:1      |
| `focus`                                       | `ground`, `panel`, `queue`, `paid`, `hover` | 3:1      |

Text on the picture cannot be computed. It stays in the dark sky at the top left of it.

## Type

- Headlines are set in Archivo Black (`font-display`), a broad, heavy face like the lettering on
  a machine. A planet's name stands in capitals. The font is ours to serve, under the OFL, and
  costs 10.5 kB ([`src/app/fonts`](../src/app/fonts/README.md)).
- All other text is set in the system's own font, so it needs no download.
- Quantities have figures of equal width: `font-mono` for amounts, `tabular-nums` elsewhere. A
  tick changes a number and moves nothing beside it.
- No text below 14 px.

## Words and tone

- Short and plain. The player is "you", in German "du".
- One word per thing in each language. The words are in [`i18n.ts`](../src/app/i18n.ts), what they
  mean is in the [glossary](./glossary.md).
- Say what is missing and what helps: "Missing 59 metal", never "Insufficient resources".
- A button says what it does: "Upgrade", "Export save".
- German runs up to a third longer. Check every new text with "Gas-Synthetisierer" beside it.

## Still open

- **The layout.** It is being drawn, with the resources in the header, a side menu and little text
  in the first view. The queue may run across or down.
- **The third resource** is "Liquid" in English and "Gas" in German.
- **Pictures** of the planet and the buildings, by night and by day.
