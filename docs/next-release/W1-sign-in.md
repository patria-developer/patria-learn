# W1. Sign in with Google

- **New:** `/sign-in` with "Continue with Google". The header has "Sign in", or for a member "Write a course" and a menu with their name, "My courses", "Admin" (admins only) and "Sign out". A session lasts 30 days.
- **New:** on a PC, a practice sign-in takes Google's place, with made-up people. [Decision 10](../decisions/010-practice-sign-in.md)
- **New:** every page tells the browser not to guess file types, not to pass its address on to other sites, and not to be shown inside another site.
- **New:** new settings: `SITE_ADDRESS`, `AUTH_SECRET`, `SIGN_IN_ISSUER`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`. The commands add them to the settings files: [going online](../going-online.md). While the Google values are empty, nobody can sign in and reading works.
- **Database:** uses `members`, `sessions`, `accounts` and `verifications`. IP addresses, browsers and Google's tokens are never stored.
- **For builders:** `currentMember()` and `memberOrSignIn(next)` from `packages/web/src/server/member.ts` say who is asking. Never read a session any other way.
- **For builders:** `safeNext()` and `signInPath()` are in `packages/web/src/address.ts`.
- **For builders:** in a browser test, `signIn(page, "Rina")` from `e2e/helpers.ts`. Also "Dimas" and "Admin Sari".
- **For builders:** only `GET /api/auth/callback/google` is open under `/api/auth`. Signing out removes what this site keeps in `sessionStorage` under keys that start with `patria:`.
- **For builders:** log an error with `whatWentWrong(error)` from `packages/web/src/server/what-went-wrong.ts`. The database puts the values of a query in its errors, such as a session's secret or an email address. What Next writes by itself goes through it too (`src/instrumentation.ts`).
