# 1. Build against standards, not vendors

**Decision.** The app only knows a Postgres address and an S3-compatible storage address. By default both run as containers next to the app, on one server, with nginx in front.

**Why.** Any host can be left by changing settings. One server is the cheapest thing that works for a small community, and the same Docker setup runs on a PC.

**The cost.** Backups, security updates and downtime are ours to handle. L3 and L5 on the board cover them.

**Image storage is SeaweedFS** because MinIO, the usual choice, was archived in 2026. The app never uses anything specific to SeaweedFS.
