# F2. Progress board

- **New:** `bun run docs` shows `docs/progress.md` as a To do, Doing and Done board, and every other doc as a page. Pages are made from the Markdown on each request, so there is nothing to rebuild.
- **For builders:** a `Next:` line moves a feature to Doing. A tick needs a `Proof:` line. The board says so when one is missing.
- **For builders:** the colors now live in `packages/platform-kit/src/styles/tokens.css`. The board already uses them.
- **Sharing:** the server only gives out files inside `docs/`, so it is safe to share its port instead of the project folder.
