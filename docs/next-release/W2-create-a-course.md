# W2. Create a course

- **New:** "Write a course" opens a form for title, description, level, topic and cover. "Create course" makes a draft that only its author can see. Pressing twice makes one course. What is typed stays in the tab until the course is made. A member can have 50.
- **New:** the course's own page, where the details can be changed and the course deleted.
- **For builders:** everything an author reads or changes is in `packages/web/src/server/writing.ts`. Changes come in at `/api/my-courses`. The words these pages say are in `packages/web/src/app/my-courses/words.ts`. The kit gained `Form` (Enter sends it) and `Hold` (visible, not usable).
