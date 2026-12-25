# G2. A version is made first, then put online

- **New:** `bun run cut patch` makes the next version and puts nothing online: it tests the commit, builds the image, clicks through it, moves these notes to `docs/changes.md` and sets the tag. `minor`, `major` or a number such as `0.3.0` work too. The first version is 0.1.0, whichever word you use. `--dry-run` only says the number, the commit and the notes.
- **Changed:** `bun run release 0.1.0` only puts a version that is made online. It no longer tests, moves notes or sets a tag, and it refuses a number that has no tag. `bun run release latest` takes the newest version. `bun run release back` is as before.
- **Changed:** a tag and an entry in `docs/changes.md` now say that a version exists, not that it is online. The commit of a version is called "Version 0.1.0".
- **For builders:** to go online, run `bun run cut patch` and then `bun run release <that number>`. The steps are in `docs/architecture.md` under "Versions and releases", and the reasons in [decision 16](../decisions/016-version-then-online.md).
