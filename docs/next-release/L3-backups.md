# L3. Backups and restore

- **New:** `deploy/nightly.sh` backs up the database and the pictures to storage outside the server, and says whether it worked. [Decision 15](../decisions/015-backups.md)
- **New:** `deploy/restore.sh` lists the backups and brings one back: `latest`, a day or a time. Over data that is there only with `--replace`, which makes a dump first. What it prints also goes to `restore.log` on the server (`bun run server logs restore`).
- **New:** `ops forget-member <email> [--yes]` shows what a member has, and with `--yes` deletes it (part of L6). On a server: `bun run server forget-member …`.
- **Settings:** `BACKUP_S3_ENDPOINT`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_BUCKET`, `BACKUP_S3_REGION`, `BACKUP_S3_PROVIDER` and `BACKUP_ALIVE_URL`. The site itself doesn't read them.
- **Database:** nothing new.
- **For builders:** `bun run test:backup` runs both scripts against a storage that misbehaves. Run it after a change to them.
