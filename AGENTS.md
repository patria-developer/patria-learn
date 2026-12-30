# Patria Learn: rules for people and agents

A member writes a course, publishes it, and anyone can read it. This file says how to work here. Keep it under 150 lines.

## Before you start

1. Read [docs/next-release/](docs/next-release/): what landed since the last version.
2. Read [docs/progress.md](docs/progress.md): what is being built and the next step of each feature.
3. Read the doc that covers your change:

| Doc | Read it for |
|---|---|
| [docs/product.md](docs/product.md) | Who it's for, what's in v1, and one agreed name for each thing |
| [docs/architecture.md](docs/architecture.md) | Data, permissions and page addresses |
| [docs/design.md](docs/design.md) | Using the kit, and how we word things |
| [docs/decisions/](docs/decisions/) | Why the big choices were made |
| [docs/changes.md](docs/changes.md) | What is in each version made so far |
| [docs/planning/](docs/planning/) | The plan, concept page and moodboard from before building started |

## Ask the owner first

- Before you start a milestone that isn't in `docs/progress.md`.
- Before anything lands on `main`: only the owner merges a pull request. Pushing a branch and opening a pull request needs no asking.
- Before you make a version, and before you put anything online.
- Before you share pages over a network. Share only the `docs/` folder, never the project: people can open everything in it, also what Git ignores, such as `docs/screens/`.

## Folders

| Folder | What it holds |
|---|---|
| `packages/platform-kit` | Everything visual: colors, fonts, parts, and a live preview of each |
| `packages/web` | The site: pages, data, sign-in. No styling |
| `packages/web/src/ops` | What a release asks a new version to do: migrate, confirm, open the pages |
| `deploy` | The Docker setup, and the scripts that release, back up and watch a server. [Its README](deploy/README.md) says what each file is for |
| `docs` | All docs |
| `e2e` | Tests that click through the real site |
| `scripts` | The commands below. `scripts/tests` holds the long test runs |

## Commands

You need Bun, Node 24.16 or newer, and Docker (on Windows: Docker inside WSL). Run `bun install` once. It also turns on the Git hooks. For tests that open pages, run `bunx playwright install chromium --only-shell` once.

| Command | What it does |
|---|---|
| `bun run dev` | The site with instant reload, at http://127.0.0.1:4000 |
| `bun run up` | Builds and starts the whole site in Docker, at http://127.0.0.1:4100. `bun run down` stops it |
| `bun run docs` | The docs and the progress board, at http://127.0.0.1:4180 |
| `bun run check` | The automatic checks. Git runs them, and the tests, before every commit |
| `bun run sample` | Puts "Intro to Git" and made-up courses into an empty database on your PC |
| `bun run test` | The quick tests |
| `bun run test:site` | Starts a throwaway copy of the site, fills it with the same courses and clicks through it in light, dark and on a phone |
| `bun run test:migrations` | Runs the migrations on an empty database and on a copy of the last version's |
| `bun run test:release` | Puts the release script through everything that can go wrong. Run it when you change `deploy/` |
| `bun run test:backup` | Makes nightly backups, loses everything and brings it back. Run it when you change backups or restoring |
| `bun run test:server` | Rehearses going online on a virtual machine on your PC, with Ubuntu 26.04. Run it when you change `deploy/`, and also with `--ubuntu 24.04`: both can run at the same time |
| `bun run cut patch` | Makes the next version: tests it, builds its image, moves the notes to `docs/changes.md` and tags it. Puts nothing online. `minor`, `major` or a number work too, and `--dry-run` only looks. The first version is 0.1.0. The Release button on GitHub runs the same command |
| `bun run release 0.1.0` | Puts a version that is made online: on your PC, or on the server when `deploy/online.env` is there. `latest` is the newest, `back` the one before |
| `bun run online` | Makes `deploy/online.env`, the server's settings, and says what is still missing |
| `bun run server <what>` | Sets the server up, shows how it is, backs up or restores. Without `<what>` it lists them |
| `bun scripts/shoot.ts <address> <name>` | Takes pictures of a page and puts them in `docs/screens/` |

## Principles

1. Reading never needs an account.
2. Drafts never leak. Public pages can only load published courses.
3. Permissions are checked on the server, in one place. If unsure, refuse.
4. Every fact has one home: one schema, one set of colors, one checklist.
5. A course link keeps working after a rename.
6. Lessons are stored as blocks and shown by one renderer, never as raw HTML.
7. Every screen has a designed empty, loading, error and refused state. A page arrives complete, so only what loads later needs a loading state.
8. Words on screen are part of the product. Every message is true.
9. "Done" needs proof: a test or a real run, in light, dark and on a phone.
10. Add a feature when two people ask for it.
11. Depend on standards, not vendors. Changing a provider changes settings, not code.
12. Leave work so the next person can pick it up without asking you.
13. Avoid unnecessary comments. Comments should explain non-obvious how and why, including important context and invariants.
14. Code is cheap. Code is liability, not productivity. Think broadly, build deliberately, write less without sacrificing clarity or maintainability.

## Making a change

1. In `docs/progress.md`, give the feature a `Next:` line. That moves it to Doing.  
2. Build it. Anything visual goes in the kit first.
   - Database change: edit `packages/web/src/server/db/schema.ts`, then run `bun run --cwd packages/web db:generate --name <what>`. Read [decision 6](docs/decisions/006-releases-only-add.md) first, and add rows for a new table to `packages/web/sample-data.sql`.
   - New setting: add it to `packages/web/src/server/settings.ts` and to `deploy/settings.example.env`. The files in `deploy/` on your PC get it the next time they're used, and `bun run online` asks for it.
   - Next.js: what you remember may be out of date. The docs of the installed version are in `packages/web/node_modules/next/dist/docs/`.
   - New kind of page: add one to `packages/web/src/ops/smoke.ts`, so a release opens it.
3. Add a note in `docs/next-release/`. [Its README](docs/next-release/README.md) shows the format.
4. Update the main doc if your change made it wrong. Write for someone who has only this repository: nothing about your own computer or other projects, and no date on a decision, because Git has it.
5. Work on a branch, never on `main`. Commit: one change per commit, with everything you changed staged. The title is `type(scope): what changed`, such as `feat(web): add a light/dark switch`. Types: feat, fix, test, perf, docs, ci, refactor, chore. Say what changed, not how your own computer is set up. A change that needs no note says why in its message: `no note: only fixes a typo`.
6. When it's done, tick the box and replace `Next:` with `Proof:`.
7. Push the branch and open a pull request. One change per pull request: its title is the commit title, and its text is the commit's body, with the `no note:` line when there is no note, because GitHub squashes it into one commit with those. [Checks](.github/workflows/checks.yml) runs the automatic checks and the quick tests on it, and the click-through tests when the change can reach the site. It can be merged once both are green.

## What "done" means

- It was tried for real, not only read. The `Proof:` line says what was run and what it showed.
- Pages were looked at in light, in dark and at phone width.
- The docs say what is true now.
- The next person can continue from the files alone.
