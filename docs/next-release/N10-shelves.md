# N10. Shelves on the catalog, the server's part

- **New:** the server can give the newest courses of each topic at once, with the newest course and what is inside it. No page shows this yet.
- **For builders:** `catalogFront()` in `server/courses.ts` is for the catalog when nothing is asked of it. It gives `{ front, alsoNew, shelves }`:
  - `front`: the newest published course, or `undefined` when there is none. A card as `listPublished` gives it, plus `chapters`, each `{ id, title, lessons: { id, title }[] }`. Make addresses with `coursePath` and `lessonPath`.
  - `alsoNew`: the next three newest cards.
  - `shelves`: `{ topic, courses, total, inTopic }` for every topic that isn't hidden, in the admin's order, also an empty one. `courses` are the newest six; the page shows the ones that fit in one row. A course in a hidden topic stands on a last shelf with `topic: undefined`. `total` counts the shelf, and `inTopic` what `?topic=` shows of it: the two are the same on every shelf with a topic.
  - A card's `topic` is the course's own, also when that topic is hidden. On a shelf, say the shelf's name.
- **New, on the page:** with nothing asked, the catalog shows a shelf for each topic with one row of its newest courses, up to six on a wide screen, and "All N" for the rest. Short shelves share a row, and a shelf alone on its row takes all of it, and an empty topic keeps its invitation. A filter, a search, a member, another order or a page number from 2 shows the list with pages, as before.
- **For builders, on the page:** `Shelves`, `Shelf` and `Invite` are in the kit's `shelf.tsx`.
