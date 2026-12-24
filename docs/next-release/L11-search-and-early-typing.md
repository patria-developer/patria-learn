# L11. Search that finds more, and nothing typed gets lost

- **Changed:** search also looks at the titles of lessons, and shows the closest courses first. Signs around words, curved quotes and dashes no longer hide a course.
- **Fixed:** what was typed before a slow phone had loaded the whole page got lost. It is kept now, on the page for a new course, its form and a lesson. Changes that the tab still has from an earlier visit go first: what a new course had comes back, and for an existing one they are offered.
- **Fixed:** the course form crashed when a chapter or lesson was deleted in another tab while it was being dragged.
- **Fixed:** after going back in the browser, the search field showed the words of a later search.
- **Changed:** when a course can't be published yet, the answer names only what the page sees missing.
- **Changed:** a printed lesson is dark words on white, also in dark mode, without the list of lessons and the buttons. Code used to come out pale grey.
- **Changed:** titles in a language written from the right, such as Arabic, start at the right in fields too, and no longer mix with the number or the words before them.
- **Changed:** with the high contrast colors of Windows, the editor shows which button is on and which block is chosen.
- **For builders:** `lib/early.ts` in the kit has `useTypedEarly` for a field that keeps its value itself. `PageHeader` has `within`, for the title of the chapter behind "Lesson 3 of 5". [Design](../design.md) says what to do with titles, fields and paper.
