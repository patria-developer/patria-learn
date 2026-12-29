# C2. Finished lessons

- **New:** a member marks a lesson as finished with a button at its end, and can take that back. Finished lessons have a check in the lists of lessons, and the course's page counts them. A visitor sees nothing new.
- **New:** `/my-learning` says how many lessons of each course are finished, and leads to the first one that isn't. The course someone was in last comes first. Finishing a lesson saves its course.
- **New:** `/privacy` says that we keep which lessons someone marked. `ops forget-member` counts and deletes them.
- **Database:** adds the table `finished_lessons`. Nothing is removed.
- **For builders:** `StartReading`, `LessonList` and `CourseOutline` take which lessons are `finished`. After `bun run sample` Wulan finished two lessons.
