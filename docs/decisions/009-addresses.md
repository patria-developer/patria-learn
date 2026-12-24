# 9. An address starts with a number that never changes

**Decision.** A course is at `/courses/12-intro-to-git`, and a lesson at `/courses/12-intro-to-git/34-your-first-commit`. Only the numbers find the page. The words are there to read. When they are old, wrong or missing, the site sends the reader on to the current address.

**Why.**

- A link keeps working after a rename, without a list of old names to keep.
- The number comes first, so a link that a chat app cut short somewhere in the words still works.
- Authors can write in any language. A title without Latin letters gives an address with only the number.

**The price.** The numbers show roughly how many courses were made. They don't open anything: a draft and an unpublished course answer the same as a course that never existed.

**Rules.**

1. Make every address with `packages/web/src/address.ts`. Never put one together by hand.
2. Send people on with a temporary redirect, never a permanent one. Browsers remember a permanent one. After renaming a course and then naming it back, the two would send the reader in circles.
3. The topic filter uses the topic's number, `/?topic=2`, for the same reason: an admin can rename a topic. The levels are fixed, so they are words: `/?level=beginner`.
4. A filtered list and its pages are addresses that last. A search and an order are not: for search engines, their one address is the same list without them.
