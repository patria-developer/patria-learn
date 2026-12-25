# G5. Versions in the docs

- **For builders:** `bun run release` asks GitHub for new tags before it looks for the version. A version made with the Release button can go online from a PC without a `git pull` first.
- **For builders:** the README says how a version is made and put online. `docs/changes.md` lists every version that was made; whether one is online, the server says (`bun run server status`).
