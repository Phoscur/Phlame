# 0036 — Every save moves along

Status: accepted (2026-12), amends [0023](0023-saves-move-along-when-rules-add.md) and
[0032](0032-the-numbers-of-the-original.md)

## Context

A save moved to other rules only if its log led to the same snapshot there (ADR 0023). So every change of
a price or a yield ended the games that had used it, and the numbers of the original ended all of them
(ADR 0032). The player read that the session is lost, and was pointed to Logout, which deletes it.

## Decision

**Every save moves along when the rules change. Sometimes that takes more than a replay, and then the
change brings what it takes.** This record promises that a save moves, not how.

The usual way is `Universe.move`:

- A log that leads to the same snapshot moves as before (ADR 0023). The player notices nothing.
- Else every command is given again, at its tick or as soon after it as the rules let it. A full queue, a
  stock that is too small or a level that is missing makes it wait (`CommandRefused.passes`). It holds up what
  follows on the same planet, or in the queue of the research, and nothing else.
- An order for which the planet lacks something that it does not make either lets the others pass until it does.
  Else a laboratory would wait for liquid at the head of the queue, and the synthesizer behind it for ever.
- What the rules refuse for good, or what still waits at the tick of the snapshot, is left out.

The result is a game that could have been played under the present rules, and its log proves it. A snapshot
that claims more than its log leads to brings nothing along.

**The player decides when.** The browser shows the migration modal: the stocks before and after, and the orders that are
done later, are not done yet or were not carried out. Nothing is stored until the player plays on. The old save
can be exported there. A file that is imported is stored as it is, so the same dialog asks.

**A better order is an offer.** The same orders, given at the same times, change places with their neighbours
as long as that gets them done sooner (`Universe.moveInBetterOrder`). It is off until the player asks for it,
and it is only offered where something is done later. It finds a better order, not always the best, and
never one that leaves undone what was done before.

The server and the sandbox move a save without asking, for they have nobody to ask.

## Consequences

- Prices, yields and what a planet starts with can change at any time.
- **The log is a contract.** A command that was ever logged, and a name like `mine-metallic`, stays readable for
  good. Whoever renames or removes one brings a translation.
- Rules that ask for more work backwards: levels may be gone that were earned under the old ones. The dialog
  says so, and does not make up for it.
- A real save of each set of rules belongs into `src/app/engine/fixtures`. A test moves every one of them.
- Only what is no game is still refused: a save without a planet or without a whole tick, or a damaged one.
