# Next release

One small note per change that isn't in a version yet. Read this folder before you start, so you know what landed since the last version.

1. Every change adds its own file, named after its feature: `R1-catalog.md`. Two people never edit the same one.
2. The note says what's new, what changed in the database, and how other builders use it. Leave out a line that has nothing to say.
3. If the change affects a main doc, such as `architecture.md`, update that doc in the same change.
4. Making a version (`bun run cut`) moves the notes to [changes.md](../changes.md) under its number and empties this folder.

```
# R1. Catalog

- **New:** a catalog of all published courses, with a topic filter and search.
- **Database:** adds the `courses` table. Nothing is removed.
- **For builders:** use the shared "published courses" query for any public page. It never returns drafts.
```

A change that needs no note says why in its commit message, on its own line: `no note: only fixes a typo`. A merge needs none: the commits inside it have their own.

A commit that slipped through without a note is made good by a later one, with the line `no note for 1a2b3c4: <reason>`.
