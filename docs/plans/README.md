# Plans — one ticket per slice of work

[PLAN.md](../../PLAN.md) says where Phlame is heading: milestones, open questions, the
icebox. A **ticket** here is one item from it that is ready to be built — one green slice,
closed by one pull request. When it lands it moves to [docs/archive/plans](../archive/plans/).

Which file for what:

- **Issue** — you found a bug or want to propose something. Start here; it is the place to
  agree on scope before anyone writes code (see [CONTRIBUTING.md](../../CONTRIBUTING.md)).
- **Ticket** — the scope is agreed and the work fits one PR. It says what changes, what
  stays out, and how we know it is done.
- **Decision record** — the work settles a structural question for good (a format, a
  boundary, a rule of the engine). That gets an ADR in [docs/decisions/](../decisions/README.md);
  the ticket links it, and the ADR outlives the ticket.

## The file

One Markdown file per ticket, named by a short slug that states the result:
`save-store-behind-one-interface.md`, not `persistence-p1.md`. The slug stays the ticket's
name in branches, commits and links, so keep it under 40 characters.

Frontmatter:

```yaml
---
status: open # open | blocked | landed
opened: 2026-12-07
priority: P2 # P1 next up, P2 soon, P3 someday
blocked-by: # only while status is blocked: the slugs it waits for
  - other-ticket
writable: # the paths this ticket may change; anything else is out of scope
  - src/data.server.ts
  - src/data.server.spec.ts
  - docs/plans/save-store-behind-one-interface.md
---
```

`writable` is the ticket's fence. A reviewer reads the diff against it: a change outside it
belongs to another ticket, or the ticket is widened first.

Sections, in this order:

- **Problem** — what is wrong or missing today, with the code it lives in.
- **Scope** — **In:** what this ticket does. **Out:** what it deliberately leaves, each
  item pointing at the ticket or PLAN entry that owns it.
- **Acceptance** — checkboxes, each one provable: a spec name, a command and its output,
  an e2e flow. "Works" is not an acceptance line. A ticket that changes what a player sees
  also names what the reviewer will look at: the screen, its state, and what should be on it.
- **Outcome** — empty while open. Filled when it lands: what changed, the PR, what the
  next slice should know.

## Landing

The PR that does the work also closes its ticket: it sets `status: landed`, writes the
`Outcome`, ticks the PLAN.md box, and moves the file to
[docs/archive/plans](../archive/plans/). Tickets that named this one in `blocked-by` drop
it and go back to `open` once nothing else blocks them.
