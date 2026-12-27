# R6. Ubuntu 26.04

- **New:** the server can run Ubuntu 26.04 LTS as well as 24.04. The setup used to refuse it.
- **Fixed:** someone who runs the setup while signed in with a password keeps password sign-ins, also on 26.04. The setup looked for that sign-in in the log under `sshd`, and 26.04 writes it as `sshd-session`.
- **For builders:** `bun run test:server` rehearses on 26.04, and on 24.04 with `--ubuntu 24.04`. Both can run at the same time. A new step, `lockout`, runs the setup over a password sign-in. The rehearsal now also works right after a version, when there are no notes yet, and on a machine whose Docker has no other networks. One that was stopped halfway no longer says that it passed.
