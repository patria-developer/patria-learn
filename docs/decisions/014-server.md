# 14. One server, behind Cloudflare, fed by the PC

## Cloudflare in front

**Decision.** Visitors reach Cloudflare, and Cloudflare reaches the server over HTTPS. The server's certificate is Cloudflare's Origin certificate, and nginx lets in only visits that carry Cloudflare's own certificate ("Authenticated Origin Pulls").

**Why.** The server's certificate lasts 15 years, so nothing renews and nothing expires unnoticed. Cloudflare takes the load of attacks and hides the server's address. The plan chose this over Cloudflare Tunnel, which can't be rehearsed without an account.

**What follows.**

- Cloudflare's certificate is the same for every customer, so it isn't enough: nginx also answers only the name in `SITE_ADDRESS`. Asked by any other name, or by the server's bare address, port 443 refuses the handshake, so it shows no certificate: ours names the domain, and would tell a scanner which server stands behind it. One case is nginx's own answer: a connection made for our name that then asks for another gets "421 Misdirected Request", without any of the site.
- That certificate (`deploy/server/cloudflare-origin-pull.pem`) ends on 1 November 2029. A release warns from 2029 on.
- `nginx.conf` stays the one place for what is served. `server/nginx.server.conf` only adds the door in front of it, so the release check on `http://nginx` works on a server as on a PC.
- Error lines of nginx, unlike its access log, hold the request with what is behind the `?`. They are written when something fails, and as a warning for each large upload that nginx first puts into a file. The address in them is the server's own or Cloudflare's; only someone who comes around Cloudflare, straight to the server, could be named there.
- Leaving Cloudflare means getting a certificate elsewhere and dropping the two lines that ask for Cloudflare's.

## The PC sends the image

**Decision.** The PC builds and tests the app image when it makes a version (`bun run cut`), and a release sends it with `docker save | ssh docker load`. The server gets no access to an image store and no access token.

**Why.** The image that was clicked through is the very one that runs, as long as the PC still has it. When it is gone, a release fetches it from where GitHub keeps it, or with `--build-here` builds it again from the version's tag: the same source, but not the same build ([decision 16](016-version-then-online.md)). Going online doesn't wait for a GitHub account, there is no token that ends, and the way can be rehearsed without a server.

**The cost.** Each release uploads the image, about 83 MB compressed. Releasing to the server needs a PC with the repository, `deploy/online.env`, `deploy/certificates/` and the SSH key. Building on GitHub can be added later.

## No user besides root

**Decision.** The setup makes no second user. Root signs in with a key only; password sign-ins are off.

**Why.** Someone who may use Docker is as strong as root. A second user would add files with the wrong owner and one more sign-in to break, not safety.

**Rules.**

1. Only nginx publishes ports: 80 and 443. The firewall doesn't stop a port that Docker opens.
2. Never add an address to nginx's log format, or `$request`, which holds what is behind the `?`.
