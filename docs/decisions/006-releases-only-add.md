# 6. A version only adds to the database

**Decision.** A version may add tables, columns and indexes. Removing or renaming waits for a later version, once nothing uses the old thing.

**Why.** The previous version of the site must always still work on the new database. Then going back only means starting the previous version again, and nothing people wrote is lost.

## Migration rules

A migration is a file with changes to the database. Each one runs once on every database.

1. **Add now, remove later.**
2. **Never edit a migration that is in a version.** Write a new one. A version can go online at any time, so its migrations may have run somewhere.
3. **Test each one twice:** on an empty database, and on a copy of the last version's database with sample data.
4. **Keep them in order.** Drizzle, our database tool, silently skips a migration dated earlier than the last one applied. That can happen when two people work at once.
5. **After going back, the older version is the one in use.** Don't remove anything until a newer version has replaced it for good.
6. **The check refuses what may break the previous version.** That is the last version made, which is not always the one online: see [decision 16](016-version-then-online.md). When a statement is safe after all, put `-- safe because: <reason>` right above it.
7. **Can't be done safely?** Then it needs planned downtime, and a maintainer's OK first.

**The last resort** is restoring the backup, for a broken database. It loses everything written since the backup.
