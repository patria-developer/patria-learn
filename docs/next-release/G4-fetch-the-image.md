# G4. The server gets the image GitHub built

- **Changed:** when this PC doesn't have the image of a version, `bun run release` fetches it from where GitHub keeps it (`ghcr.io/<owner>/<repository>:<version>`) and sends it to the server as before. It used to build it again from the tag.
- **Changed:** when the image can't be fetched, the release stops, changes nothing and says why.
- **New:** `bun run release 0.1.0 --build-here` builds the image on this PC from the version's tag instead. Use it when GitHub can't be reached, or doesn't have the image, such as for a version made on another PC.
- **For builders:** `PATRIA_IMAGES` names another place to fetch from. See "Putting a version online" in `docs/architecture.md`.
