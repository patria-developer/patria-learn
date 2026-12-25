# 10. A standard sign-in server, with a practice one on a PC

**Decision.** The site signs members in with any OpenID Connect server, found by one address, the setting `SIGN_IN_ISSUER`. On a server that is Google. On a PC, the copies for building and testing run a small one of our own with made-up people, `deploy/practice/sign-in.mjs`.

**Why a server's address, and not Better Auth's built-in Google option.**

- The built-in option only ever talks to Google. With an address, another provider is a change of settings. [Decision 1](001-standards-not-vendors.md)
- The same code runs in development, in the tests and on the server. Only the address differs.

**Why practice exists.**

- A Google key needs the owner's account. Without practice, nothing that needs a member could be built or tried before that.
- A test can't sign in to Google, and can't ask Google for an unverified email, a changed name or a cancel. The practice server does all of these.

**The price.** Practice checks no password: whoever can open its page can be anyone, an admin too. It is only in `deploy/practice/compose.practice.yml`, which no server's setup includes. Don't share a copy that runs it, so not port 4100 or 4000, with people who shouldn't be able to write or unpublish there.

**Rules.**

1. Never add `compose.practice.yml` to `serverStack` or to `deploy/server/release.sh`.
2. Practice follows the standard, not our code: discovery, PKCE, nonce, RS256. If it needs a shortcut to work, the site is wrong.
3. Only a real Google key proves that Google behaves the same. [Going online](../going-online.md) says how to get one.
