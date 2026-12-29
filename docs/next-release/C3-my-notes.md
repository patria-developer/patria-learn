# C3. The page of notes, and bookmarks

- **New:** a member bookmarks a lesson with a button at its end, to come back to it.
- **New:** `/my-learning/notes` lists what they wrote and bookmarked, the last one first. It can be searched, and narrowed to one course or to bookmarks. It and `/my-learning` lead to each other.
- **New:** `/privacy` tells about bookmarks. `ops forget-member` counts and deletes them.
- **Database:** adds the column `bookmarked_at` to `lesson_notes`. Nothing is removed.
- **For builders:** the kit has `NoteRows`. What "Show more" does under a list is now in `lib/more-rows.tsx`, for `CourseRows` too. After `bun run sample` Wulan has a note and a bookmark.
