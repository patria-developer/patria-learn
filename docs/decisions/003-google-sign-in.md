# 3. Sign in with Google only

**Decision.** Members sign in with Google, through Better Auth. Accounts are stored in our own database.

**Why.** Many members aren't programmers, so GitHub would shut them out. No passwords means no password resets and no leaked passwords.

**Later.** Better Auth supports other ways to sign in, so adding one doesn't touch existing accounts.
