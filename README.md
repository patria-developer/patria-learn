# Patria Learn

Patria Learn is where Patria Developer members learn from mentors. Mentors write the courses, and anyone can read them for free, without an account.

Mentors and sessions are still being built, so for now every member can write: [where it's going](docs/product.md#where-its-going) has the three steps. [CONTRIBUTING.md](CONTRIBUTING.md) says how to join in.

## Run it

You need Bun, Node 24.16 or newer, and Docker (on Windows: Docker inside WSL).

```
bun install
bun run up        # the whole site in Docker, at http://127.0.0.1:4100
bun run sample    # puts made-up courses into an empty database
```

`bun run dev` gives the site with instant reload at http://127.0.0.1:4000. `bun run check` and `bun run test` are what Git runs before every commit. [AGENTS.md](AGENTS.md) lists every command.

The site on your PC signs you in with made-up people instead of Google, and one of them is an admin. Keep its ports to yourself.

## Where things are

| Folder | What it holds |
|---|---|
| [packages/platform-kit](packages/platform-kit) | Everything visual: colors, fonts, parts, and a live preview of each at `/kit` |
| [packages/web](packages/web) | The site: pages, data, sign-in |
| [deploy](deploy/README.md) | The Docker setup, and the scripts that release the site, back it up and watch it |
| [scripts](scripts) | The commands, and in `scripts/tests` the long test runs |
| [e2e](e2e) | Tests that click through the real site |
| [docs](docs) | What the product is, how it is built, and why |

## Read next

- [CONTRIBUTING.md](CONTRIBUTING.md): how to help, how to take an issue, and the rules for using AI agents.
- [docs/product.md](docs/product.md): where it's going, who it is for, and the name of each thing.
- [docs/architecture.md](docs/architecture.md): data, permissions and page addresses.
- [docs/design.md](docs/design.md): the kit, and how the site words things.
- [docs/progress.md](docs/progress.md): what is built and what comes next.
- [docs/decisions](docs/decisions/): why the big choices were made.
- [docs/going-online.md](docs/going-online.md): putting it on a server.
- [AGENTS.md](AGENTS.md): the rules for changing this repository, for people and agents.

## Versions

A version is made first and put online after, as two steps.

- **Make one:** on GitHub, Actions, Release, Run workflow. Or on a PC: `bun run cut patch`. Both test `main`, build the image, click through it, move the notes of [docs/next-release](docs/next-release/) to [docs/changes.md](docs/changes.md) and set the tag. The first version is 0.1.0.
- **Put one online:** on a PC, `bun run release 0.1.0`, or `latest`. `bun run release back` starts the one before.

[docs/architecture.md](docs/architecture.md) has the steps, and [decision 16](docs/decisions/016-version-then-online.md) the reasons.

## Licence

[MIT](LICENSE): use, change and share the code freely, and keep the notice. It covers this repository, not the courses that members write on a site that runs it.
