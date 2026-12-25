# N5. The course page

- **Changed:** the cover and the facts stand at the left and stay there while the lessons scroll. Chapters and lessons stand at the right, a long course in columns on a wide screen. The page runs from side to side.
- **Changed:** the button says "Start reading", and "Go on with lesson N" when the browser remembers a lesson of the course. That lesson's row says "You stopped here".
- **New:** a course of more than 20 lessons has a box to find one by a word of its title or by its number.
- **Changed:** the topic, the level and the author's name lead to the catalog.
- **For builders:** `CourseHeader` takes `topic`, `level` and `author` as `{ name, href }`, and `picture`, which it hands to `CourseCover`. New parts: `CourseLayout`, `CourseOutline`, `StartReading`. `Page` has a width `full`. `Breadcrumb` takes `parents`, for crumbs none of which is the current page, and `oneLine`.
