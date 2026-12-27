# 0029 — The player sets the output

Status: accepted (2026-12)

## Context

A building may consume a resource, like a power plant that burns liquid. In the original such a plant goes
on giving energy without any liquid. The engine never did: the stock is a limit. When it is empty, the
building is halted at 0 %, and the lack of energy slows the mines.

What was missing is the way back. A phelopment always had a speed from 0 to 100 %, but no command set it.

## Decision

- **The player sets the output of a building** from 0 to 100 % in steps of ten, as in the original. Both its
  yield and its consumption go by it.
- **It is a command of its own, `regulate`**, with an entry in the log. It counts at once and takes no slot in
  the queue.
- **A building whose resource runs out stands at 0 %, and stays there** until the player sets it again. The
  engine does not remember what it was set to and starts nothing by itself.
- **Only what stands and yields or consumes something** can be set. The steps are no part of the rules that
  a universe is known by: a log with other steps would replay as it was played.
- **An order that waits for resources looks again whenever one runs out**, because the rates change then.

## Consequences

- A plant that burns more than comes in needs a player who looks after it: a lower output, a bigger mine, or a
  stock that lasts until the next visit.
- Starting such a plant again by itself, at the output it was set to, stays open. It would need a stock at
  which it is worth it, or the plant would switch on and off with every few ticks.
- Saves stay as they are.
