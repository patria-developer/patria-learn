# C3. A note under a lesson

- **New:** a member writes a note under a lesson, with "Write a note". It saves by itself, like a draft, and only they see it. It isn't on paper. A visitor sees nothing new.
- **New:** `/privacy` tells about notes. `ops forget-member` counts and deletes them.
- **Database:** adds the table `lesson_notes`. Nothing is removed.
- **For builders:** `useSaving` and what belongs to it now also serve `app/courses/lesson-note.tsx`. After `bun run sample` Wulan has a note.
