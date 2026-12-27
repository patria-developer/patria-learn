# Going online

What only you can do, in order: making accounts and filling in values. The computer does the rest. You never type a command on the server.

**All values go into one file on your PC, `deploy/online.env`.** Make it with `bun run online`. It fills in the random passwords, lists what is still empty and checks what you filled in. Run it after each step. It never shows a secret, and running it again changes nothing you filled in.

Keep a copy of `deploy/online.env`, `deploy/certificates/` and your SSH key in a password manager. With them and this repository you can build the whole server again. Never put them in a chat or in Git.

Nobody has followed these steps with real accounts yet. Cloudflare, the hosting companies and Google rename their screens now and then.

## The steps

Steps 1 to 3 have waiting times, so start with them. Nothing is visible to anyone before step 8.

### 1. A domain

1. Buy one, or take one you have.
2. Make a free account at <https://dash.cloudflare.com>, press **Add a domain** and pick the **Free** plan.
3. Cloudflare shows two name servers. Put those in at the shop where you bought the domain. It can take a day until Cloudflare says **Active**.
4. Turn on two-step sign-in for this account: it holds the domain and the backups.

### 2. A key for the server

A key signs you in to the server without a password. On your PC, in PowerShell:

```
ssh-keygen -t ed25519
Get-Content ~/.ssh/id_ed25519.pub
```

Press Enter at every question. The one line that the second command shows is what you give away. The file without `.pub` never leaves the PC, except to your password manager.

### 3. A server

1. Order a VPS (a rented computer): **Ubuntu 26.04 LTS** (24.04 works too), 2 GB memory, 40 GB disk, an **Intel or AMD** processor (not ARM), with an **IPv4** address.
2. Paste the line of step 2 where it asks for an SSH key. **It has to let `root` sign in with that key.** Most companies do. Some (such as Amazon, Google and Oracle) only let a user such as `ubuntu` in: take another. The setup then stops and says `root may not sign in`, or `Couldn't sign in`.
3. In `deploy/online.env`: `SERVER=root@` and the server's address.
4. Keep your sign-in at the hosting company. Its "console" page is the way in when SSH doesn't work.

If the hosting company has its own firewall, let ports 22, 80 and 443 through.

### 4. Cloudflare, once the domain is Active

1. **DNS**, add record: type **A**, the name you want (such as `learn`), the server's address, **Proxied** on. In `online.env`: `SITE_ADDRESS=https://learn.example.org`, with your own name. Take the final address now: search engines stay out until step 10, and changing it later means changing Google too.
2. If your address is the bare domain (`example.org`), add a second record for people who type `www`: type **CNAME**, name `www`, target `@`, **Proxied** on. The site sends them on. Skip this for a name such as `learn`: the free certificate doesn't cover `www.learn`.
3. **SSL/TLS**, Overview: press **Configure**, choose **Full (strict)**.
4. **SSL/TLS**, Origin Server, **Create Certificate**: leave everything as it is. Save the first box as `deploy/certificates/site.pem` and the second as `deploy/certificates/site.key`. The second is shown once. Lost it? Make a new one.
5. Same page, **Authenticated Origin Pulls**: turn **Global** on. The server only lets visits in that come through Cloudflare, and this is how it knows.
6. Turn **off**:
   - **Email Address Obfuscation** (your domain, **Security**, **Settings**): it rewrites the address on `/privacy`.
   - **Bot Fight Mode** (same page): it can stop our own check of the site.
   - **Web Analytics** (not under your domain but in the account's menu: **Web Analytics**, **Manage site**, **Disable**): it is on by default for free domains, and it measures visitors, which `/privacy` says we don't.

### 5. Storage for backups

1. In Cloudflare: **Storage & databases**, **R2**. Go through the checkout (free up to 10 GB; it may ask for a card).
2. Create a bucket named `patria-backup`, not public.
3. In the bucket's settings, **Bucket lock rules**: prefix `dumps/`, 25 days. Then nobody can delete a backup of the database before that, not even a broken server.
4. Make a key: R2 **Overview**, **Account Details**, **API Tokens**, **Manage**, **Create Account API token**. Pick **Object Read & Write**, only for this bucket.
5. Copy the three values into `online.env`: `BACKUP_S3_ENDPOINT` (starts with `https://`, without the bucket's name), `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`. The secret is shown once.

### 6. Alerts

1. Make a free account at <https://healthchecks.io>.
2. Make two checks:
   - **Site**: every 5 minutes, grace 15 minutes. Its address goes into `ALIVE_URL`.
   - **Backup**: every day, grace 6 hours. Its address goes into `BACKUP_ALIVE_URL`.

The server calls these addresses while all is well. When the calls stop, the service mails you.

### 7. GitHub

This keeps a second copy of the code. Going online doesn't wait for it: your PC sends the site to the server itself. **Until you have done this step, the code exists only on your PC**, and without it the server can't be built again.

Choose the account, whether the repository is private or public (private is the safe start), and which name and email the commits carry. Everyone who can open the repository sees those, and every old version of every file, so look through the history before you make it public. Sign in with `gh auth login`, check the account with `gh auth status`, then make the repository and push.

After you make a version, send it there too, with its tag: `git push --follow-tags`. A plain `git push` leaves the tags behind, and a new server is built from them. `bun run cut` reminds you.

### 8. Go online

On your PC:

```
bun run online           nothing under "Wrong", and nothing missing to go online
bun run server setup     makes the server ready. Running it again changes nothing
bun run cut patch        makes the first version, 0.1.0: tests it, builds it and tags it. Nothing goes online yet
bun run release 0.1.0    sends that version to the server and starts it. It asks you to type the number again
bun run server nightly   the first backup, at once and not only at night
```

The version can also be made on GitHub, in place of `bun run cut patch`: Actions, Release, Run workflow, with "for real" ticked. `bun run release 0.1.0` then finds it by itself.

A release sends the image that was tested when the version was made, and when your PC doesn't have it, it first fetches it from where GitHub keeps it (ghcr.io). While the package is private, ghcr.io only hands it to a Docker that is signed in. Sign in once, where Docker runs: `docker login ghcr.io`, with your GitHub name and a token that may read packages (the scope `read:packages`). When the package is made public on GitHub, nobody needs to. If GitHub can't be reached, or doesn't have that version's image, add `--build-here`, as in `bun run release 0.1.0 --build-here`: your PC then builds it from the version's tag.

Then open your address, and look at healthchecks.io: **both checks must be green**. **Site** turns green with the setup, **Backup** only with a backup that worked. A check that never got a call never mails you.

### 9. Google, so members can sign in

Reading works without this. Do it any time after step 4, and not long before you need it: Google deletes a key that nobody used for six months.

1. Open <https://console.cloud.google.com/auth/overview>. Make a project, such as "Patria Learn", or pick one.
2. Press **Get started**.
   - **App name:** Patria Learn. **User support email:** yours.
   - **Audience:** **External**. Internal lets only people of one Google Workspace organization in. Don't pick Personal Mode: it can't be changed later.
   - **Contact information:** your email. Accept Google's policy and create.
3. Open <https://console.cloud.google.com/auth/clients> and press **Create client**.
   - **Application type:** Web application.
   - **Authorized redirect URIs:** add exactly these, letter for letter.
     - `https://YOUR-DOMAIN/api/auth/callback/google` for the server.
     - `http://127.0.0.1:4200/api/auth/callback/google` to try the key on your PC. Google allows plain http only for this.
   - JavaScript origins can stay empty. Press **Create**.
4. **Copy the Client ID and the Client secret now**, or download the file. Google shows the whole secret only this once.
5. In `online.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and your own Google email in `ADMIN_EMAILS`.
6. Release the version that is online once more, so the server reads them: `bun run release <its number>`, such as `bun run release 0.1.0`. The release presses the sign-in button itself and checks that it leads to Google.
7. Open `/sign-in`, sign in, and check that your name is in the account menu and that **Admin** is there.

Everyone can sign in at once, also while Google says "Testing": the site only asks for name, email and picture, and for those Google needs no list of test users.

#### Later: show the app's name on Google's screen

Until Google has checked your brand, its screen shows the domain and not "Patria Learn".

1. In Google Search Console, add your domain. It gives you one text record for Cloudflare's DNS.
2. In Google Auth Platform, **Branding**: home page, the address of `/privacy`, and the domain under **Authorized domains**.
3. **Audience**: **Publish app**.
4. **Branding**: **Verify Branding**.

Google's page also names a link to terms of service. The site has no such page yet. If the form insists on it, add one first.

### 10. Open to everyone

1. In `online.env`: `CONTACT_EMAIL`, an address you read. `/privacy` shows it as who to ask. Look at that page first.
2. In `online.env`: `OPEN_TO_SEARCH=yes`, and release the version that is online once more. (`bun run online` refuses this while `CONTACT_EMAIL` is empty.)
3. Then tell people.

## When someone asks to have everything deleted

`bun run server forget-member <email>` shows what will go; add `--yes` to delete it. **Keep each such request for 31 days, and after a restore go through them again**: a backup brings the person back, and `/privacy` promises to delete them again.

## Changing a setting later

Change it in `deploy/online.env` on your PC, then release the version that is online once more: `bun run release <its number>`. Never change `server.env` on the server: the next release writes it anew.

## The server is gone

You need: `deploy/online.env`, `deploy/certificates/`, your SSH key and this repository. All your data is in the storage of step 5.

1. Order a new server, as in step 3, with the same SSH key line.
2. Put its address into `SERVER` in `online.env`, and into the A record at Cloudflare.
3. If the new server has the old one's address, tell your PC to forget the old server: `ssh-keygen -R <address>`.
4. `bun run server setup`
5. `bun run release <the number that was online>`. `git tag --list "v*"` shows the versions that exist; not every one of them was online. If you had gone back from a version, take the one you went back to. The site is now up, but empty. **Don't sign in yet.** The nightly backup refuses to run, so the empty site can't cover your backups.
6. `bun run server restore latest`. (`bun run server restore` alone lists the backups, to take an older one.) If it says there is data here because someone already signed in, add `--replace`.
7. `bun run server nightly`, and look that both checks are green.

Everyone has to sign in again. Members who were deleted after the backup was made are back: go through the requests you kept, and run `bun run server forget-member <email>` for them again.

## Something is wrong: where to look

| What you see | What to do |
|---|---|
| A mail about **Site** | Open your address. Then `bun run server status`, and `bun run server logs alive`: it says why no sign went out |
| A mail about **Backup** | `bun run server logs nightly` says why. After fixing it: `bun run server nightly` |
| The release says the public address doesn't answer well | It names the likely reason (DNS, certificate, Origin Pulls, SSL mode). The site inside keeps running. Fix it at Cloudflare and open the address again |
| The release stopped | What it said last is the reason. `bun run server logs release` shows it again. Running the same command again finishes a release whose connection dropped |
| A new version is bad | `bun run release back` |
| The site shows errors | `bun run server logs app`, `logs nginx`, `logs db`, `logs storage` |
| The disk is filling up | `bun run server status`. No sign of life goes out above 90 % |
| SSH doesn't work | Use the "console" page of your hosting company |
| The certificate has to be replaced | Make a new one as in step 4, save both files, and release the version that is online once more |

The server installs security updates by itself and restarts at 04:30 when one needs it. The site is back by itself after that.

### Sources

- <https://support.google.com/cloud/answer/15544987> Get started with the Google Auth Platform
- <https://developers.google.com/identity/protocols/oauth2/web-server> Creating a web client, and the rules for redirect addresses
- <https://support.google.com/cloud/answer/15549945> External, Testing and In production
- <https://support.google.com/cloud/answer/15549049> Branding and its verification
