# deploy

The Docker setup of the site, and the scripts that release it, back it up and watch it. A server gets this folder as `/opt/patria-learn`, with the same folders inside and without `practice/` and the `Dockerfile`.

Every script works from this folder, wherever it lies itself: `server.env`, `certificates/`, `state/` and `backups/` are looked for here.

## Every site

| File | What it is for | Who runs it |
|---|---|---|
| `Dockerfile` | Builds the app image: the site, plus `ops.mjs` | `bun run up`, `bun run cut` |
| `compose.yml` | nginx, the app, the database and the image storage | `bun run up`, `server/release.sh` |
| `nginx.conf` | What nginx serves and how | nginx, through `compose.yml` |
| `settings.example.env` | Every setting, with what it means. The settings files are made from it | `bun run up`, `bun run online` |

## practice/: only on a PC

| File | What it is for | Who runs it |
|---|---|---|
| `compose.practice.yml` | Adds the practice sign-in server, in Google's place | `bun run up`, `bun run dev`, `bun run test:site` |
| `compose.dev.yml` | Opens the database, the image storage and the practice sign-in to the PC | `bun run up`, `bun run dev` |
| `sign-in.mjs` | The practice sign-in server, with made-up people | Docker, through `compose.practice.yml` |
| `nginx.conf` | Puts the practice sign-in behind nginx | nginx, through `compose.practice.yml` |

## server/: releasing, and what only a server has

| File | What it is for | Who runs it |
|---|---|---|
| `release.sh` | Puts a version online, or goes back to the one before. The image is on the machine already: `bun run release` takes it there from the PC, which fetches it first when it doesn't have it | `bun run release`, `backup/restore.sh` |
| `setup-server.sh` | Makes a fresh Ubuntu server ready | `bun run server setup` |
| `status.sh` | How the server is doing, in one screen | `bun run server status` |
| `ops.sh` | Runs one of the site's own commands with the version that is online | `bun run server forget-member` |
| `compose.server.yml` | Adds ports 80 and 443 and HTTPS to `compose.yml` | `release.sh`, when `SITE_ADDRESS` starts with `https://` |
| `nginx.server.conf` | HTTPS, and only for visits that come through Cloudflare | nginx, through `compose.server.yml` |
| `cloudflare-origin-pull.pem` | Cloudflare's certificate, which every visit has to show | nginx, through `compose.server.yml` |

## backup/: backups outside the server

| File | What it is for | Who runs it |
|---|---|---|
| `nightly.sh` | Sends the database and the pictures to the storage outside | `timers/patria-nightly.timer`, `bun run server nightly` |
| `restore.sh` | Lists the backups and brings one back | `bun run server restore` |
| `backup-lib.sh` | What the two share | `nightly.sh`, `restore.sh` |
| `compose.backup.yml` | rclone, which copies to and from the storage outside | `nightly.sh`, `restore.sh` |

## timers/: what the server does by itself

| File | What it is for | Who runs it |
|---|---|---|
| `alive.sh` | Sends the sign of life when the site works | `patria-alive.timer`, `server/setup-server.sh` once |
| `patria-alive.service`, `patria-alive.timer` | Run `alive.sh` every 5 minutes | systemd. `server/setup-server.sh` installs them |
| `patria-nightly.service`, `patria-nightly.timer` | Run `backup/nightly.sh` every night at 03:00 | systemd. `server/setup-server.sh` installs them |

## Not in Git

| File or folder | What it is |
|---|---|
| `dev.env`, `test.env`, `server.env` | Settings with random passwords, made by the scripts |
| `online.env` | The server's settings, made by `bun run online`. A release takes it there as `server.env` |
| `certificates/` | The site's certificate and key, from Cloudflare |
| `state/` | What a release remembers: the version online, the one before, and the setup files of each |
| `backups/` | The dumps that releases make |
