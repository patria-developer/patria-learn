# F8. Release command

- **New:** `bun run release 0.2.0` tests a version, builds it, backs up, migrates, confirms, switches and opens the pages. It goes back by itself when a page fails. `bun run release back` goes back by hand.
- **New:** `bun run test:release` tries every bad case on a throwaway copy: a failed migration, one that is dated too early, a version that crashes, a missing setting, a failed backup, a release killed halfway, and more.
- **New:** each version keeps the `compose.yml` and `nginx.conf` it was released with, so going back brings those back too. A change in one of them needs a new version number.
- **For builders:** the steps are in `docs/architecture.md` under Releases. Only the owner decides when to release.
