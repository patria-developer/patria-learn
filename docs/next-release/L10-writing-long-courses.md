# L10. Writing long courses, and larger letters

- **New:** the chapters in the course form fold, one by one or all at once. A folded chapter shows how many lessons it has, and whether a title in it is typed but not added. A lesson can be dropped on it: it goes to the end, and the chapter opens. When the author comes back from a lesson, the chapters are as they were. A reload unfolds them all.
- **Changed:** typing in the form of a course with 100 lessons no longer lags. Adding, folding and moving are faster too.
- **Fixed:** on a phone, the page could jump away under a lesson that was being dragged, right after a chapter or lesson was added.
- **Changed:** when a reader sets larger letters in the browser, all text grows, and the boxes around it too. Before, titles, buttons and badges stayed small.
- **Changed:** the courses an admin took off are shown 20 at a time.
- **Changed:** in a lesson, a list deep inside other lists no longer makes the page wider than a phone.
- **For builders:** `bun run check` stops text sizes in pixels in the kit. Use `rem`. `takenOffCourses` now gives a page of courses, like `newestCourses`.
