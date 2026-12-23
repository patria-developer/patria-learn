# Patria Learn: rules for people and agents

A member writes a course, publishes it, and anyone can read it. This file says how to work here. Keep it under 150 lines.

## Before you start

1. Read [docs/next-release/](docs/next-release/): what landed since the last release.
2. Read [docs/progress.md](docs/progress.md): what is being built and the next step of each feature.
3. Read the doc that covers your change:

| Doc | Read it for |
|---|---|
| [docs/product.md](docs/product.md) | Who it's for, what's in v1, and one agreed name for each thing |
| [docs/architecture.md](docs/architecture.md) | Data, permissions and page addresses |
| [docs/design.md](docs/design.md) | Using the kit, and how we word things |
| [docs/decisions/](docs/decisions/) | Why the big choices were made |
| [docs/changes.md](docs/changes.md) | Everything released so far |
| [docs/planning/](docs/planning/) | The plan, concept page and moodboard from before building started |

## Folders

| Folder | What it holds |
|---|---|
| `packages/platform-kit` | Everything visual. Built in F3 |
| `packages/web` | The site: pages, data, sign-in. Built in F4 |
| `docs` | All docs |
| `scripts` | Commands for building, checking and releasing |

## Commands

Run `bun install` once first.

| Command | What it does |
|---|---|
| `bun run docs` | Shows the docs and the progress board at http://127.0.0.1:4180 |
| `bun run test` | Runs the tests |
| `bun scripts/shoot.ts <address> <name>` | Takes pictures of a page in light, dark and at phone width |

## Principles

1. Reading never needs an account.
2. Drafts never leak. Public pages can only load published courses.
3. Permissions are checked on the server, in one place. If unsure, refuse.
4. Every fact has one home: one schema, one set of colors, one checklist.
5. A course link keeps working after a rename.
6. Lessons are stored as blocks and shown by one renderer, never as raw HTML.
7. Every screen has a designed empty, loading, error and refused state.
8. Words on screen are part of the product. Every message is true.
9. "Done" needs proof: a test or a real run, in light, dark and on a phone.
10. Add a feature when two people ask for it.
11. Depend on standards, not vendors. Changing a provider changes settings, not code.
12. Leave work so the next person can pick it up without asking you.

## Making a change

1. In `docs/progress.md`, give the feature a `Next:` line. That moves it to Doing.
2. Build it. Anything visual goes in the kit first.
3. Add a note in `docs/next-release/`. [Its README](docs/next-release/README.md) shows the format.
4. Update the main doc if your change made it wrong.
5. Commit. One change per commit.
6. When it's done, tick the box and replace `Next:` with `Proof:`.

## What "done" means

- It was tried for real, not only read. The `Proof:` line says what was run and what it showed.
- Pages were looked at in light, in dark and at phone width.
- The docs say what is true now.
- The next person can continue from the files alone.
