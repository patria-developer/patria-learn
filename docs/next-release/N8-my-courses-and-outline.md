# N8. My courses, and a new course that starts with its outline

- **Changed:** My courses is a list of rows in the new look, and the page without any course invites its author to write one.
- **Changed:** a new course asks only for its title. It opens on its own page with the cursor in "Chapter title", and Enter goes on to the lessons. An empty lesson has a "Write" button, and opens with the cursor in its text.
- **Changed:** a course's page has the chapters and lessons at the left, "About the course" in the middle and Publish or Save changes at the right of a wide screen. Each chapter and lesson has its own buttons to rename, move and delete, in place of a menu. A chapter without lessons is deleted without asking.
- **Changed:** pressing Publish or Save changes too soon lists what is missing, and each line leads to its field. A draft needs a topic only when it is published.
- **Database:** `courses.topic_id` may be empty, and a published course must have one. Only drafts are ever without. The previous version's Publish of such a draft is refused by that rule, so after going back a version its author picks a topic by saving the course first.
- **For builders:** `POST /api/my-courses` needs only `title`. `topicId` is `null` for a course without a topic, in what is saved and what `myCourse` gives. A topic that was picked can be changed, not taken away. New parts: `MyCourseRows`, `CoverMark`, `CourseState`, `CourseSketch`, `Desk`, `ProblemList`, `DoneNote`, `Invitation`, `MovesBetweenPages`, and `FormBar beside`.
- **Changed:** every lesson in the outline has the button that opens its text: "Write" while it is empty, "Edit" after.
