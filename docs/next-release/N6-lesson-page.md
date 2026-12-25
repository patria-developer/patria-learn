# N6. The lesson page

- **Changed:** the outline stands beside the text, and on a phone in a sheet behind a button under the title. On a wide screen the page runs from side to side: the outline at the left edge, the text in the middle, "Next lesson" and the lesson's headings at the right.
- **Changed:** a line shows how far the reader is. Previous and Next stand at the end. After the last lesson a box says the course is finished, with ways to the catalog, the course page and the lesson before.
- **New:** code has a "Copy" button. A long course has a box to find a lesson in the outline.
- **New:** a lesson written right to left runs that way as a whole.
- **New:** the reader's browser keeps the last lesson read, under `last-lesson`. Nothing is sent anywhere.
- **For builders:** `packages/platform-kit/src/lib/last-lesson.ts` is the one home of what the browser keeps: read it with `readLastLesson()`. `SidebarLayout` takes `sheetId` and `beside`; a `LessonHeader` with the same `outlineId` opens the sheet. `LessonNav` no longer has `finishHref`: use `CourseEnd`. `Page` has a width `column`. The lesson editor follows `lib/lesson-classes.ts`, so its text now has these spaces and headings too.
