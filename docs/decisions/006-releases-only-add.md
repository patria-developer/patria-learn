# 6. A release only adds to the database

**Decision.** A release may add tables, columns and indexes. Removing or renaming waits for a later release, once nothing uses the old thing.

**Why.** The previous version of the site must always still work on the new database. Then going back only means starting the previous version again, and nothing people wrote is lost.

## Migration rules

A migration is a file with changes to the database. Each one runs once on every database.

1. **Add now, remove later.**
2. **Never edit a released migration.** Write a new one.
3. **Test each one twice:** on an empty database, and on a copy of the last release's database with sample data.
4. **Keep them in order.** Drizzle, our database tool, silently skips a migration dated earlier than the last one applied. That can happen when two people work at once.
5. **After going back, the older version is the one in use.** Don't remove anything until a newer version has replaced it for good.
6. **The check refuses what may break the previous version.** When a statement is safe after all, put `-- safe because: <reason>` right above it.
7. **Can't be done safely?** Then it needs planned downtime, and the owner's OK first.

**The last resort** is restoring the backup, for a broken database. It loses everything written since the backup.
