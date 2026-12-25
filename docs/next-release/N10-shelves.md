# N10. Shelves on the catalog, the server's part

- **New:** the server can give the newest courses of each topic at once, with the newest course and what is inside it. No page shows this yet.
- **For builders:** `catalogFront()` in `server/courses.ts` is for the catalog when nothing is asked of it. It gives `{ front, alsoNew, shelves }`:
  - `front`: the newest published course, or `undefined` when there is none. A card as `listPublished` gives it, plus `chapters`, each `{ id, title, lessons: { id, title }[] }`. Make addresses with `coursePath` and `lessonPath`.
  - `alsoNew`: the next three newest cards.
  - `shelves`: `{ topic, courses, total, inTopic }` for every topic that isn't hidden, in the admin's order, also an empty one. `courses` are the newest four. A course in a hidden topic stands on the shelf of the topic named "Other"; without such a topic, a last shelf with `topic: undefined` holds it. `total` counts the shelf, and `inTopic` what `?topic=` shows of it: use `inTopic` for "All 5".
  - A card's `topic` is the course's own, also when that topic is hidden. On a shelf, say the shelf's name.
