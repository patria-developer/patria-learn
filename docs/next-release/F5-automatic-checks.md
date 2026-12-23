# F5. Automatic checks

- **New:** `bun run check` looks at six things: every commit has its note, all styling comes from the kit, migrations are in order and only add, the progress list has its proof, the docs are in shape, and the types fit.
- **For builders:** Git runs the checks and the quick tests before every commit, once you've run `bun install`.
- **For builders:** a migration that removes, renames or tightens something is refused. When it is safe, start the file with `-- safe because: <reason>`.
