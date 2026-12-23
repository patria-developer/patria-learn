# F7. Docker setup

- **New:** `bun run up` starts nginx, the site, the database and the image storage with one command. `bun run dev` runs the site with instant reload on the same database.
- **New:** `bun run test:site` starts a throwaway copy of all of it and clicks through the pages.
- **For builders:** settings files with random passwords are made for you in `deploy/`. They are never committed. When a new setting comes along, your file gets it by itself.
- **For builders:** reach the image storage through `packages/web/src/server/storage.ts`. It works with any S3-compatible storage.
- **Good to know:** all of it together uses about 210 MB of memory when idle, and 470 MB after 3,000 catalog pages at 180 a second.
