# G3. A Release button on GitHub

- **For builders:** a version can be made on GitHub: Actions, Release, Run workflow. It runs `bun run cut` on main with the word or number you give it. Without "for real" it runs everything and keeps nothing. For real it keeps the image at `ghcr.io/<owner>/<repository>:<version>`, sends the version's commit and tag to main and lists the version under Releases. Nothing goes online: that stays `bun run release <version>` on a PC.
- **For builders:** for real it needs the variable `RELEASE_BY` (who may press it) and the secret `RELEASE_TOKEN` (the token of an admin) in the repository's settings.
