# 15. Backups

**Decision.** `deploy/backup/nightly.sh` sends the database and the pictures to S3-compatible storage outside the server, and `deploy/backup/restore.sh` brings them back. A file readers download is a row of `images` with its bytes in the same storage ([decision 17](017-files.md)), so wherever this says pictures, files are among them. Both need only bash and Docker, run rclone in its own container, and take the same lock as a release.

## What a night does, in this order

1. Dumps the database without the open sign-ins, reads the dump back, sends it to `incoming/`, downloads it and compares. Only then it becomes `dumps/<time>-<version>.dump`. This comes first because it only adds, and one damaged picture must not leave the database without a backup.
2. Checks that every picture the database knows is in the site's storage, with its size. If not, it stops before anything outside is moved or deleted: an empty or broken storage must never empty the backup.
3. Copies new pictures to `pictures/`. Removed ones move to `deleted/<date>/`.
4. Checks that every picture the dump knows is outside.
5. Deletes what is older than 30 days, by the date in the name. The newest 7 dumps stay. Dumps that releases left on the server go after 30 days too.
6. Removes unused pictures and sign-ins that ended (`ops clean-up`), and sends the sign of life.

Any failure ends the night with exit code 1 and no sign of life. The service behind `BACKUP_ALIVE_URL` then mails the owner.

## Why

- **Waiting place for dumps.** A lock on `dumps/` (Cloudflare R2, 25 days) keeps a bug or a break-in from deleting them. It would also keep a broken upload there, so a dump only gets in after it came back the same.
- **Date in the name, not the upload date.** A picture from last year that is removed today must stay 30 more days.
- **A server must have made or restored the backups outside before it may add to them.** A new server has an empty database. A night from it would push empty dumps over the real ones, and after 7 of them the real ones could be deleted. `nightly.sh --adopt` overrules this.
- **The restore is one transaction.** `pg_restore` writes the whole dump as SQL first, then `psql` drops the old tables and loads the new ones in a single transaction. The database is either what it was, or all of the backup. It needs no right to make databases.
- **Pictures come back before the database**, so a restored row never points at nothing. With `--without-missing-pictures`, a picture that neither the backup nor the server has loses its row in the same transaction.
- **The restore keeps the lock until the site is online**, and runs on the server through `tee`, so a dropped connection doesn't leave it half done.
- **Not encrypted by us.** That key would be one more thing that can be lost with the server. The bucket is private and its key opens only that bucket.
- **Pictures are compared by their content.** SeaweedFS 4.59 gives the MD5 of each file as its ETag: checked for files from 1 KB to 70 MB, uploaded as the app does it. So `rclone --checksum` compares content and not only size.

## The price

- A backup is up to a day old.
- A dump is made and sent whole every night.
- What a member had is gone from the backups after 30 days. When nights stop working, the newest 7 dumps stay longer.
- Restoring brings back members who were deleted after the backup was made.
- The keys for the storage outside are in `server.env`, on the server. `compose.yml` blanks them for the site's own containers, so whoever gets into the site doesn't get them; `rclone` and the `backup` helper do.
