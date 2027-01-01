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
7. **A symbol before a word.** A resource, a time or a control shows its symbol first. Where there is
   room a word may stand beside it, and a screen reader always gets the word.
8. **The more often a control is used, the larger it is.** The next level has the largest button of a
   card, the way down a small one in the fold. None is smaller than 44 px, so a thumb hits it.

## Colour

Night is the default, day is for bright surroundings. The player chooses one of them, or what the
system says, in the side menu. The browser keeps the choice; a save does not hold it. Both show
the same game: every colour has one name and two values, and the markup only knows the name. The
values are in
[`styles.css`](../src/app/styles.css) and nowhere else. The [catalog](./styleguide.md#the-catalog)
shows them all.

### Tokens

| Token              | Role                                                       |
| ------------------ | ---------------------------------------------------------- |
| `ground`           | the page                                                   |
| `panel`            | what lies on the page: a menu, a dialog, the fold          |
| `queue`            | the build queue and the orders waiting in it               |
| `paid`             | the order that is paid for and running, a notice           |
| `hover`            | a control under the pointer                                |
| `veil`             | dims the page behind a dialog                              |
| `halo`             | the outline of text that stands on a scene                 |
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
| `research`         | the laboratory, the technologies and the place of research |
| `industry`         | the factories, which make buildings go up faster           |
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
| `research`                                    | `ground`, `panel`, `queue`, `paid`          | 4.5:1    |
| `industry`                                    | `ground`, `panel`, `queue`, `paid`          | 4.5:1    |
| `ink`, `short`                                | `halo`                                      | 4.5:1    |
| `metallic`, `crystalline`, `liquid`           | `halo`                                      | 3:1      |
| `on-action`                                   | `action`                                    | 4.5:1    |
| `edge`                                        | `ground`, `panel`, `queue`, `paid`          | 3:1      |
| `focus`                                       | `ground`, `panel`, `queue`, `paid`, `hover` | 3:1      |

Text on a picture has no ground that could be computed. It brings its own: the class `outlined` lays an
outline of `halo` around the letters, 2 px wide and even on all sides, which fades out into a short
shadow. The text is readable on whatever lies behind it, without a box that hides the picture. A button
that holds such text takes the outline over. The name of a planet has the
dark outline by day too, because its picture always is dark at that side.

## Layout and menu

The button at the top left stays there while the page scrolls. It opens the side menu, which holds what is not the game itself: the way to a part of the page, language,
appearance, session, clock and tick. The time slider is a development tool and stands there too.

- **From 1024 px on** the menu stands beside the page and pushes it aside. The browser keeps whether
  it is open, and the page's head applies that before the first paint, so nothing jumps.
- **Below 1024 px** it starts closed and fills the screen. The page behind it is `inert`.
- One button opens and closes it, and does not move. Its name stays "Menu"; `aria-expanded` says
  the state. Escape closes the menu and gives the focus back to the button. A question that is open
  in the menu closes first.
- A closed menu is not displayed, so Tab does not reach it.
- At its foot stands how many times as fast as the original this universe builds and researches, above
  the clock.
- The links to the planet and to its buildings lead to the planet in view.

The state is `data-menu` on `<html>` ([`menu.ts`](../src/app/menu.ts)). The variant `menu-open:`
styles whatever depends on it.

## Several planets

One planet has the whole page. Several stand side by side, each in a column that holds its stock, its
picture, its queue and its buildings, as a phone shows them.

- A column is at least 384 px wide, and the columns share the room that is left. Three fit beside the
  open menu at 1440 px, four at 1920 px. More planets scroll sideways.
- Where fewer than two columns fit, one planet fills the screen. A sideways move always stops on a
  planet.
- Each column scrolls up and down by itself, so its stock stays at its top.
- While not all columns fit, a row at the top names the planets, marks the one in view and leads to
  each.
- When several are in view, the marked one is the last that was chosen or used.
- Sizes follow the width of the column, not the window's.

The game has one planet so far. The [catalog](./styleguide.md#the-catalog) shows three, at
`catalog.html?page=several-planets`.

## The stock of a planet

The stock belongs to its planet and stays at the top of it: metal, crystal, liquid and energy. No
stock lies under the button of the menu. Each cell shows a silhouette, the name and the full amount, never
"1.2M". Energy is not stored, so its cell shows the balance with its sign.

- Selecting a cell opens what stands behind the amount: the rate per tick, or how much of the energy
  is used. One is open at a time; selecting it again, Escape or leaving it closes it.
- `1.284.000` of everything fits one line at 390 px. Cells wrap when an amount needs more room, and
  below 360 px they stand two by two.
- A full store carries a sign, a line under the amount and the words "Store full" for a screen
  reader. It follows the limit that the engine gives the stock. The present universe sets no limit,
  so today only the [catalog](./styleguide.md#the-catalog) shows it.

Whatever a link or the keyboard scrolls to ends below the stock of its planet, however high that is.

A strip of light, 3 px high in `accent` like the progress in the build queue, runs below the stock from left to right and is full when the tick
ends, which is when the amounts change. It stands still while the time slider holds a tick, and goes on
once a second for whoever asks for less motion. It has no word of its own: the side menu writes the tick
and its percentage.

A tick redraws only what is different, so it takes away neither the focus nor an open detail.

## Building cards and scenes

A card is a scene with its name, its level and the price written on it, and the button of the next
level. The price is all that the level takes: resources and, below them, the build time. The button says
which level that is and in what time it would be done if it were ordered now. That counts the wait for
the queue and for the stock, for which the engine plays the whole queue. While the stock is too small
the time stands in `short`, and the fold says what is missing.

- A card is 196 px high and has no frame. Two stand in a row where the list has 720 px or more, one
  where it has less. Both look the same.
- The number of the level stands at the top left and the price at the top right, one resource below
  the other. The name stands at the bottom left in one line, and the button at the bottom right,
  124 by 44 px on every card: as large as a thumb, with room for a level of three digits.
- Text has no box, so the scene shows behind it, and is [`outlined`](#allowed-pairs). Only the button has
  a box: `panel` with the outline `edge`.
- A name is 18 px high, and 14 px where the list has less than 360 px.
- One scene of 744 px serves every width. A wider card shows more land to both sides, and the building
  stands in the 324 px in the middle, which every phone shows.
- A scene is land and building. Each building has its own land, with the moon in a place that no part
  of the building reaches. Both are in [`building.drawings.ts`](../src/app/building.drawings.ts).
  Every level up to 40 adds something; above 40 the picture stays the same.
- The state is what the economy and the queue say: running, idle (no yield), under construction (its
  order has begun) or halted (its speed is zero). Shapes tell them apart, colour only helps, and the
  title of the picture says it in words. The card writes it nowhere else.
- Level 0 has three steps. Nothing ordered: only land, which shows what the place is good for. An order
  that waits: the site is marked out, until the order is cancelled. The order runs: a scaffold.
- The level, the price and the button count the orders that already wait: "Level 1 → 2" offers
  level 3.
- At the highest level, counted the same way, there is no price, and "Complete" stands where the button
  was, as outlined text. The way down stays in the fold.
- The name and the picture open the [fold](#the-fold-below-a-card).

### The colour of a scene

- Land and sky keep neutral colours by night and by day. No resource tints them.
- The building has the colour of its resource, clearly from level 1 on. Growth shows in what stands
  there, not in how much colour it has.
- Text and numbers keep `ink` and `muted`.
- A card has no coloured border, because the building carries the colour. An order in the queue, which
  is small, has a border in that colour.
- A building looks the same wherever it is shown: the same shapes, light and place. Only the crop
  differs.

### Movement in a scene

- Only a running building moves, in one or two places, slowly, and never behind the text.
- What moves lies above the still picture on a layer of its own. It changes only `transform` and
  `opacity` and holds no blur, so the browser never paints it again.
- A loop has no seam: smoke and bubbles come and go, a turning point is soft. Each card has its own
  beat, so no two move in step.
- Nothing moves outside the screen, or for whoever asks for less motion. A tick does not restart a
  movement; only a new level or a new state draws the picture again.

The [catalog](./styleguide.md#the-catalog) shows every building by level and by state, and
the three steps of level 0.

## The fold below a card

Everything a card leaves out folds out below its scene: one or two short sentences, how the building
scales, what is missing, and the way down.

- The table begins with the level that stands and goes on with the next five that orders could reach,
  fewer near the highest level:
  what each takes, how long it takes, and what it gives and uses in a tick. The one that the button
  orders stands in `action`. The heads are symbols.
- The figures are the engine's, for full energy. While energy is short, a line says at how many
  percent the mines work.
- One card of a planet is folded out at a time. Selecting its name or its picture again, or Escape,
  folds it in, and the focus is on the name. The card beside it keeps its height.
- The fold stays open and current while ticks pass and orders are given.
- "Downgrade" and "Destroy" stand only here, as a symbol with the price beside it, and with their word
  in a wide place. "Destroy" would take the last level away, so it opens a question first, with the
  focus on "Keep it".
- A full build queue takes no orders and says so. The buttons stay reachable (`aria-disabled`), so the
  focus does not fall off the page.

## Technologies

- They stand in a list of their own below the buildings, on every planet, because the whole empire has
  them.
- A technology is a round emblem on a chart, where a building is a place. The ring has one notch for
  each level. The researched ones are lit in `research`, the one under way in `accent`.
- Its card has the parts of a building card in the same places, and is lower. There is no way down.
- What has to stand first is written above the name, in `short`. The button then shows a lock and stays
  reachable. A building that depends on something does the same.

## The research

- The empire researches one thing at a time (`researchSlots`), and every planet shows it.
- In a wide place the research has a heading and a list of its own below the build queue.
- In a narrow place it is one more slot at the end of the strip, set apart by a wider gap. While
  nothing is ordered at all, the strip takes no room.
- An order in it looks and behaves like one in the build queue. It says "Researching" instead of
  "Building".
- While the laboratory of the planet that pays changes its level, it says "Waits for the laboratory". Its
  progress stands still, and the time until it is done includes the wait. The cards of the technologies
  say why.

## The build queue

The queue stands where there is room for it: beside the buildings when the planet has at least 896 px
for both, above them when it has less. The width of the planet decides, not the window's, so an open
side menu and other planets count.

Beside the buildings it is a list:

- Each order shows its position, the building and the level it leads to, what it does or waits for,
  and when it is done. The running one shows its progress too. An order whose turn comes before the
  stock is enough says so, in `short` and with the hourglass.
- No row says when its order starts: that is when the one above it is done, and the same time twice
  reads like a mistake.
- The times are the engine's forecast for the orders as they stand.
- A started order is paid for, stands on `paid` and has no cancel.
- "3 / 5" counts the orders against the limit the engine gives.
- An empty queue keeps its heading, "0 / 5", and the buildings keep their width beside it, so the
  first order moves no button away from under the pointer.
- An order that a later one counts on has no cancel: the building would end below level 0 or beyond its
  highest level.

Above the buildings it is one strip, 56 px high, and an empty queue takes no room:

- It has as many equal slots as the planet can take orders. Free slots are faint dashed outlines. Slots
  that do not fit take another line. The strip never scrolls sideways, because sideways is the next
  planet.
- A slot shows the building, the level the order leads to and a time of at most six characters: until
  the order is done, whether it runs or waits. An arrow down beside the level marks a downgrade.
- The picture is the scene of the card, cropped to the building. It has the same shapes, light and
  place. `focus` in [`building.drawings.ts`](../src/app/building.drawings.ts) says where to crop.
- The border has the colour of the resource. The running order has a stronger border and a progress
  line in that colour. Level and time stand in `ink` on calm ground: `panel` by night, also by day, which
  lets 12% of the picture through. `colours.spec.ts` computes its contrast. Colour is
  never the only sign: the picture and the name of the slot say the same.
- A slot is a button with a full name: "Metal Mine to level 13, done in 18m". The strip is named
  "Build queue, 4 of 5" and has no visible heading.
- Selecting a slot opens one line below the strip, with Cancel for an order that waits. Selecting it
  again, Escape or leaving the queue closes it. One line is open at a time.
- A tick changes neither what is open nor the focus. When the opened order starts, its line stays and
  loses Cancel. When it ends or is cancelled, the line closes and the slot that takes its place has the
  focus. After the last order the heading "Buildings" has it.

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

- **The third resource** is "Liquid" in English and "Gas" in German.
- **Pictures** of the planet, by night and by day.
