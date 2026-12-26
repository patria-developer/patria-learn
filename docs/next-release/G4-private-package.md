# G4. The image of a private package

- **Changed:** when the image store refuses the image of a version, `bun run release` now names both ways on: sign Docker in (`docker login ghcr.io`, with a token that may read packages), or make the package public. It used to say only that the package has to be public.
- **For builders:** a private package works. See "Putting a version online" in `docs/architecture.md`.
