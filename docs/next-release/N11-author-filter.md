# N11. A member's courses, the server's part

- **New:** the server can keep the catalog to one member's courses, together with topic, level, search and order. No page shows this yet.
- **For builders:**
  - In the address a member is `?author=<id>`, their id and not their name. Read it with `authorFrom` from `address.ts` and make it with `catalogPath({ author })`. Every card and `publishedCourse` now have `authorId`; it is `null` for a course that no member wrote, so show the name without a link then.
  - Pass it on: `listPublished({ author, topicId, level, search, sort, page })` and `countPublished(search, author)`.
  - `publishedAuthor(author)` gives `{ id, name }` for the top of the list, or `undefined` when nothing of theirs is published. Answer that with a 404, also for an `?author=` that `authorFrom` refuses.
  - Keep `author` in what the filters, the search box, the order and the page links send along, and in the canonical address of `pageTags`.
- **New, on the page:** an author's name on a card and on the front table leads to `?author=<id>`: their courses under their name, with a way back to all courses. The privacy page says so.
- **For builders, on the page:** the sample courses' authors have members now, except "Patria Developer", so their names are links. Only Rina, Dimas and Admin Sari can sign in.
