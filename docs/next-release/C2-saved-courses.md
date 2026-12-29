# C2. Saved courses

- **New:** a member can save a course with "Save course" on its page, and finds it on `/my-learning` on every device. "My learning" is in the header and in the account menu. A visitor sees nothing new: reading still asks for no account.
- **New:** `/privacy` says that we keep which courses someone saved. `ops forget-member` counts and deletes them.
- **Changed:** with more than two links in it, the header has two rows up to 1024 pixels wide. On one row they left the search box no room.
- **Database:** adds the table `saved_courses`. Nothing is removed.
- **For builders:** `bun run sample` lets Wulan have three saved courses, one of them unpublished.
