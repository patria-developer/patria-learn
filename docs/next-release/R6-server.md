# R6. The server

- **New:** `bun run online` makes `deploy/online.env`, the one file with every setting of the server, and says what is still missing.
- **New:** with that file, `bun run release` goes to the server over SSH; without it, as before. A release online asks for the version again (`--yes` skips that). A released version can be sent again.
- **New:** `bun run server setup|status|nightly|restore|forget-member|logs`, and `deploy/setup-server.sh`, which makes a fresh Ubuntu 24.04 ready.
- **New:** HTTPS behind Cloudflare. nginx logs no addresses and nothing behind the `?`.
- **For builders:** a server's settings are in `deploy/settings.example.env`; add a new one there and `bun run online` asks for it. A new file in `deploy/` goes to the server once it's committed. `docs/going-online.md` has the owner's steps.
