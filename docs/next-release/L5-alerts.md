# L5. Alerts and updates

- **New:** every 5 minutes the server opens its own public address and sends a sign of life to `ALIVE_URL` when the database and the pictures work and the disk is under 90 % full. When the signs stop, that service mails the owner.
- **New:** security updates of Ubuntu and Docker install themselves, with a restart at 04:30 when one needs it.
- **For builders:** `deploy/alive.sh`, run by `deploy/patria-alive.timer`.
