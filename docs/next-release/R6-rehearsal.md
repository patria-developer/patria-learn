# R6. The rehearsal of the server

Members notice nothing: this only tests.

- **New:** `bun run test:server` rehearses the way to a server on a virtual machine: setup (also cut off halfway), releases over SSH, visits through a pretend Cloudflare, the sign of life, a restart, a night and a restore on a second, empty server. `--plant all` proves that each step can fail.
- **For builders:** run it after a change to the server's scripts, next to `bun run test:release` and `bun run test:backup`. On Windows it stops when the disk runs low. `--keep` leaves the server to look around in.
- **Run so far:** one whole run passed, 65 results in 14 minutes. With `--plant all`, all 8 planted mistakes turned their step red.
