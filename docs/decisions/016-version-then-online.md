# 16. A version is made first, and put online separately

**Decision.** `bun run cut` makes a version: it tests the commit, builds the image, clicks through it, moves the notes to `docs/changes.md` and sets the tag. It puts nothing online. `bun run release` puts a version that has its tag online, and does nothing else: no tests, no notes, no tag.

**Why.**

- What is online is chosen, not a side effect. Making a version never touches the server, and putting one online never changes the repository.
- Every time a version goes online it takes the same way: the first time, after a changed setting, after going back, on a new server.
- Making a version needs no settings of the server, no key and no person to answer a question. So another machine can make versions later, and the PC only chooses which one runs.

**What follows.**

- A tag and an entry in `docs/changes.md` say that a version exists. They don't say that it is or ever was online. The server knows what runs there: `bun run server status`.
- The image is built from the commit before the notes move, and the tag goes on the commit that moves them. That commit changes only files in `docs/`, and the image holds none, so the image is the one of the tag. A test holds this.
- The image that goes online is the one that was tested when the version was made. A PC that doesn't have it fetches it from where GitHub keeps it (`ghcr.io/<owner>/<repository>:<version>`; while that package is private, Docker on the PC signs in to read it) and sends it on to the server, which signs in to no image store.
- `bun run release <version> --build-here` is the exception: it builds the image on the PC from the version's tag. That is the same source, but not the build that was tested. A release never does this by itself: when the image can't be fetched, it stops.
- A version can be skipped: the server can go from 0.1.0 to 0.3.0. The migration check compares each version with the one made before it ([decision 6](006-releases-only-add.md)). After such a jump, going back lands on a version the newest migrations were never checked against. Before a migration removes something with `-- safe because:`, think of every older version that may still be online.
- A version that turns out bad is not taken back out of Git. Make the next one.
- GitHub can make a version too: the Release button runs the same `bun run cut` on main ([the workflow](../../.github/workflows/release.yml)). For real it keeps the image at `ghcr.io`, sends the version's commit and tag to main and lists the version under Releases. Otherwise it runs everything and keeps nothing.
- `main` only takes pull requests, and the version's commit is the one exception. It changes nothing but `docs/`, and it exists only after everything passed. So the button needs the token of an admin, and a list of who may press it for real.
- The first version is 0.1.0.
